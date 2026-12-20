package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"
)

type axValue[T any] struct{ Value T }
type axNode struct {
	NodeID           string
	BackendDOMNodeID int
	Role             axValue[string]
	Name             axValue[*string]
	Value            *axValue[any]
	Ignored          bool
	ChildIDs         []string
	Properties       []struct {
		Name  string
		Value axValue[any]
	}
}
type frame struct{ ID, LoaderID, URL string }
type tree struct {
	refs map[string]int
	text string
}

func (c *client) tree() (tree, error) {
	var ft struct{ FrameTree struct{ Frame frame } }
	if err := c.call("Page.getFrameTree", nil, &ft); err != nil {
		return tree{}, err
	}
	page := ft.FrameTree.Frame
	var ax struct{ Nodes []axNode }
	if err := c.call("Accessibility.getFullAXTree", params{"frameId": page.ID}, &ax); err != nil {
		return tree{}, err
	}
	return render(page, ax.Nodes)
}

// Match JSON.stringify for reference IDs and the v1 signed extension protocol.
// JSON's optional HTML and JavaScript line-separator escapes change signed bytes.
func compactJSON(v any) []byte {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(v); err != nil {
		panic(err)
	} // Only JSON values and string maps.
	b := bytes.TrimSuffix(buf.Bytes(), []byte{'\n'})
	if !bytes.Contains(b, []byte("\\u202")) {
		return b
	}
	out := b[:0]
	for len(b) > 0 {
		if bytes.HasPrefix(b, []byte("\\\\")) {
			out = append(out, b[:2]...)
			b = b[2:]
			continue
		}
		if bytes.HasPrefix(b, []byte("\\u2028")) || bytes.HasPrefix(b, []byte("\\u2029")) {
			out = append(out, 0xe2, 0x80, 0xa8+b[5]-'8')
			b = b[6:]
			continue
		}
		out = append(out, b[0])
		b = b[1:]
	}
	return out
}

var salaryRun = regexp.MustCompile("[\ue031-\ue03a]+(?:[.~-][\ue031-\ue03a]+)*[kK千万薪元]")

func salaryText(s string) string {
	return salaryRun.ReplaceAllStringFunc(s, func(run string) string {
		return strings.Map(func(r rune) rune {
			if r >= '\ue031' && r <= '\ue03a' {
				return '0' + (r - '\ue031')
			}
			return r
		}, run)
	})
}

func noSpaces(s string) string {
	return strings.Map(func(r rune) rune {
		if unicode.IsSpace(r) {
			return -1
		}
		return r
	}, s)
}

func (n *axNode) name() string {
	if n.Name.Value == nil {
		return ""
	}
	return *n.Name.Value
}

func (n *axNode) flags() []string {
	var flags []string
	for _, p := range n.Properties {
		key, v := p.Name, p.Value.Value
		switch key {
		case "focused":
			if n.Role.Value == "RootWebArea" {
				continue
			}
			fallthrough
		case "disabled", "readonly", "required":
			if v == false {
				continue
			}
		case "checked", "selected", "expanded", "pressed":
		default:
			continue
		}
		if v == true {
			flags = append(flags, key)
		} else {
			flags = append(flags, fmt.Sprint(key, "=", v))
		}
	}
	return flags
}

func render(page frame, nodes []axNode) (tree, error) {
	if len(nodes) == 0 {
		return tree{}, errors.New("当前页面没有可访问性树。")
	}
	byID := make(map[string]*axNode, len(nodes))
	for i := range nodes {
		byID[nodes[i].NodeID] = &nodes[i]
	}
	refs := make(map[string]int)
	lines := []string{"URL " + string(compactJSON(page.URL))}
	boss := strings.HasPrefix(page.URL, "https://www.zhipin.com/")
	var visit func(string, int, string) error
	visit = func(id string, depth int, parent string) error {
		n := byID[id]
		if n == nil {
			return nil
		}
		role := n.Role.Value
		name := strings.TrimSpace(n.name())
		text := role == "StaticText"
		switch role {
		case "InlineTextBox", "LineBreak":
			return nil
		case "ListMarker":
			if strings.IndexFunc(name, func(r rune) bool { return unicode.IsLetter(r) || unicode.IsNumber(r) }) < 0 {
				return nil
			}
		}
		if text && (name == "" || name == parent) {
			return nil
		}
		flags := n.flags()
		anonymous := name == "" && n.Value == nil && len(flags) == 0
		wrapper := slices.Contains([]string{"generic", "group", "list", "paragraph", "section", "none", "LabelText"}, role)
		landmark := slices.Contains([]string{"RootWebArea", "main", "navigation", "banner", "complementary", "contentinfo", "region", "ListMarker"}, role)
		skip := n.Ignored || (anonymous && wrapper)
		item := !skip && role == "listitem" && anonymous
		first := len(lines)
		if !skip && !item {
			var fields []string
			if !text {
				fields = append(fields, role)
			}
			if n.BackendDOMNodeID != 0 && !wrapper && !landmark {
				hash := sha256.Sum256(compactJSON([]any{page.LoaderID, n.BackendDOMNodeID, role, n.Name.Value}))
				ref := strconv.FormatUint(binary.BigEndian.Uint64(hash[:8])>>16, 10)
				if _, exists := refs[ref]; exists {
					return fmt.Errorf("重复节点引用 %s", ref)
				}
				refs[ref] = n.BackendDOMNodeID
				fields = append(fields, "["+ref+"]")
			}
			if name != "" {
				display := name
				if boss {
					display = salaryText(name)
				}
				fields = append(fields, string(compactJSON(display)))
			}
			if n.Value != nil {
				fields = append(fields, "value="+string(compactJSON(n.Value.Value)))
			}
			lines = append(lines, strings.Repeat("  ", depth)+strings.Join(append(fields, flags...), " "))
		}
		childDepth, label := depth+1, ""
		if skip {
			childDepth, label = depth, parent
		} else if slices.Contains([]string{"link", "button", "heading", "tab", "option", "menuitem", "checkbox", "radio", "switch"}, role) {
			label = name
			if name != "" && len(n.ChildIDs) > 1 {
				var joined strings.Builder
				for _, child := range n.ChildIDs {
					node := byID[child]
					if node == nil || node.Role.Value != "StaticText" {
						joined.Reset()
						break
					}
					joined.WriteString(node.name())
				}
				if noSpaces(joined.String()) == noSpaces(label) {
					return nil
				}
			}
		}
		for _, child := range n.ChildIDs {
			if err := visit(child, childDepth, label); err != nil {
				return err
			}
		}
		if item && len(lines) > first {
			lines[first] = strings.Repeat("  ", depth) + "- " + strings.TrimLeft(lines[first], " ")
		}
		return nil
	}
	if err := visit(nodes[0].NodeID, 0, ""); err != nil {
		return tree{}, err
	}
	return tree{refs, strings.Join(lines, "\n")}, nil
}
