package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/gorilla/websocket"
)

type params map[string]any

// Each CLI invocation owns one socket and issues one command at a time.
// Consume interleaved events while awaiting the response, including early loads.
type client struct {
	ws                            *websocket.Conn
	seq                           int
	session, pointerWorld, loaded string
}

type message struct {
	ID                int
	SessionID, Method string
	Params, Result    json.RawMessage
	Error             *struct{ Message string }
}

func (c *client) read() (message, error) {
	var m message
	if err := c.ws.ReadJSON(&m); err != nil {
		return m, err
	}
	if m.SessionID != c.session {
		return m, nil
	}
	switch m.Method {
	case "Runtime.executionContextCreated":
		var event struct {
			Context struct {
				Origin, UniqueID string
				AuxData          struct{ Type string }
			}
		}
		if err := json.Unmarshal(m.Params, &event); err != nil {
			return m, err
		}
		ctx := event.Context
		if ctx.Origin == "chrome-extension://ipfgogoeaoffdbapjlhljjbcfgcbmphn" && ctx.AuxData.Type == "isolated" {
			c.pointerWorld = ctx.UniqueID
		}
	case "Runtime.executionContextsCleared":
		c.pointerWorld = ""
	case "Page.lifecycleEvent":
		var event struct{ Name, LoaderID string }
		if err := json.Unmarshal(m.Params, &event); err != nil {
			return m, err
		}
		if event.Name == "DOMContentLoaded" {
			c.loaded = event.LoaderID
		}
	}
	return m, nil
}

func (c *client) call(method string, args params, out any) error {
	c.seq++
	req := params{"id": c.seq, "method": method}
	if c.session != "" {
		req["sessionId"] = c.session
	}
	if args != nil {
		req["params"] = args
	}
	deadline := time.Now().Add(15 * time.Second)
	if err := c.ws.SetWriteDeadline(deadline); err != nil {
		return err
	}
	if err := c.ws.WriteJSON(req); err != nil {
		return fmt.Errorf("%s: %w", method, err)
	}
	if err := c.ws.SetReadDeadline(deadline); err != nil {
		return err
	}
	for {
		m, err := c.read()
		if err != nil {
			return fmt.Errorf("%s: %w", method, err)
		}
		if m.ID != c.seq {
			continue
		}
		if m.Error != nil {
			return fmt.Errorf("%s：%s", method, m.Error.Message)
		}
		if out != nil {
			return json.Unmarshal(m.Result, out)
		}
		return nil
	}
}

func (c *client) attach() error {
	var info struct{ CommandLine string }
	if err := c.call("SystemInfo.getInfo", nil, &info); err != nil {
		return err
	}
	if !slices.Contains(strings.Fields(info.CommandLine), "--boss-cli-client") {
		return errors.New("端口被其他浏览器占用")
	}
	var targets struct {
		TargetInfos []struct{ Type, Subtype, TargetID string }
	}
	if err := c.call("Target.getTargets", nil, &targets); err != nil {
		return err
	}
	var pages []string
	for _, t := range targets.TargetInfos {
		if t.Type == "page" && t.Subtype == "" {
			pages = append(pages, t.TargetID)
		}
	}
	if len(pages) == 0 {
		return errors.New("没有可操作的标签页")
	}
	var visible []string
	for _, id := range pages {
		var attached struct{ SessionID string }
		c.session = ""
		if err := c.call("Target.attachToTarget", params{"targetId": id, "flatten": true}, &attached); err != nil {
			return err
		}
		c.session = attached.SessionID
		if len(pages) == 1 {
			return nil
		}
		var state struct {
			Result           struct{ Value string }
			ExceptionDetails *exception
		}
		if err := c.call("Runtime.evaluate", params{"expression": "document.visibilityState", "returnByValue": true}, &state); err != nil {
			return err
		}
		if state.ExceptionDetails != nil || state.Result.Value == "" {
			return fmt.Errorf("无法读取标签页可见性 %s", id)
		}
		if state.Result.Value == "visible" {
			visible = append(visible, c.session)
		} else {
			c.session = ""
			if err := c.call("Target.detachFromTarget", params{"sessionId": attached.SessionID}, nil); err != nil {
				return err
			}
		}
	}
	if len(visible) != 1 {
		return errors.New("请保留一个可见的 Boss CLI 窗口并选中目标标签页")
	}
	c.session = visible[0]
	return nil
}

func connect() (*client, error) {
	port, ok := os.LookupEnv("BOSS_CLI_REMOTE_DEBUGGING_PORT")
	if !ok {
		port = "53470"
	}
	n, err := strconv.ParseUint(port, 10, 16)
	if err != nil || n == 0 || strconv.FormatUint(n, 10) != port {
		return nil, fmt.Errorf("无效的调试端口 %s", port)
	}
	host := "127.0.0.1:" + port
	ws, err := dial(host)
	if err == nil {
		c := &client{ws: ws}
		if err = c.attach(); err == nil {
			return c, nil
		}
		ws.Close()
	}
	return nil, fmt.Errorf("无法连接 Boss CLI (%s)，请检查客户端和端口。%w", host, err)
}

func rejectRedirect(*http.Request, []*http.Request) error { return errors.New("不允许重定向") }

func dial(host string) (*websocket.Conn, error) {
	httpClient := http.Client{Timeout: 3 * time.Second, CheckRedirect: rejectRedirect, Transport: &http.Transport{DisableKeepAlives: true}}
	res, err := httpClient.Get("http://" + host + "/json/version")
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, errors.New(res.Status)
	}
	var version struct{ WebSocketDebuggerURL string }
	if err := json.NewDecoder(io.LimitReader(res.Body, 65536)).Decode(&version); err != nil {
		return nil, err
	}
	address := version.WebSocketDebuggerURL
	if !strings.HasPrefix(address, "ws://"+host+"/devtools/browser/") {
		return nil, errors.New("非预期 CDP 地址")
	}
	d := websocket.Dialer{HandshakeTimeout: 5 * time.Second}
	ws, _, err := d.Dial(address, nil)
	return ws, err
}

func (c *client) navigate(address string) error {
	if err := c.call("Page.enable", nil, nil); err != nil {
		return err
	}
	if err := c.call("Page.setLifecycleEventsEnabled", params{"enabled": true}, nil); err != nil {
		return err
	}
	var nav struct{ LoaderID, ErrorText string }
	if err := c.call("Page.navigate", params{"url": address}, &nav); err != nil {
		return err
	}
	if nav.ErrorText != "" {
		return fmt.Errorf("导航失败 %s", nav.ErrorText)
	}
	if err := c.ws.SetReadDeadline(time.Now().Add(30 * time.Second)); err != nil {
		return err
	}
	for nav.LoaderID != "" && c.loaded != nav.LoaderID {
		if _, err := c.read(); err != nil {
			return fmt.Errorf("等待 DOMContentLoaded 失败: %w", err)
		}
	}
	return nil
}
