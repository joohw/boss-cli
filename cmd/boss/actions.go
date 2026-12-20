package main

import (
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
)

//go:embed prepare.js
var prepareElement string

type point struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

type exception struct {
	Text      string
	Exception struct{ Description string }
}

func (e *exception) Error() string {
	if e.Exception.Description != "" {
		return e.Exception.Description
	}
	return e.Text
}

func (c *client) pointer(action params) error {
	if c.pointerWorld == "" {
		if err := c.call("Runtime.enable", nil, nil); err != nil {
			return err
		}
	}
	if c.pointerWorld == "" {
		return errors.New("当前页面未加载 Boss CLI 指针扩展，请检查插件版本并刷新网页。")
	}
	var result struct{ ExceptionDetails *exception }
	err := c.call("Runtime.callFunctionOn", params{
		"uniqueContextId":     c.pointerWorld,
		"functionDeclaration": "function(action) { return globalThis.showBossPointer(action); }",
		"awaitPromise":        true, "arguments": []params{{"value": action}},
	}, &result)
	if err != nil {
		return err
	}
	if result.ExceptionDetails != nil {
		return fmt.Errorf("显示操作指针失败：%w", result.ExceptionDetails)
	}
	return nil
}

func (c *client) prepare(t tree, ref, mode string) (point, error) {
	id, ok := t.refs[ref]
	if !ok {
		return point{}, errors.New("节点不存在或引用已过期，请重新执行 boss snapshot。")
	}
	var node struct{ Object struct{ ObjectID string } }
	if err := c.call("DOM.resolveNode", params{"backendNodeId": id}, &node); err != nil {
		return point{}, err
	}
	var response struct {
		Result           struct{ Value point }
		ExceptionDetails *exception
	}
	err := c.call("Runtime.callFunctionOn", params{
		"objectId": node.Object.ObjectID, "functionDeclaration": prepareElement,
		"arguments": []params{{"value": mode}}, "returnByValue": true,
	}, &response)
	if err != nil {
		return point{}, err
	}
	if response.ExceptionDetails != nil {
		return point{}, response.ExceptionDetails
	}
	return response.Result.Value, nil
}

func (c *client) mouse(kind string, p point, opts params) error {
	opts["type"], opts["x"], opts["y"] = kind, p.X, p.Y
	return c.call("Input.dispatchMouseEvent", opts, nil)
}

func (c *client) act(mode string, args []string) error {
	t, err := c.tree()
	if err != nil {
		return err
	}
	p, err := c.prepare(t, args[0], mode)
	if err != nil {
		return err
	}
	if mode == "fill" {
		return c.call("Input.insertText", params{"text": args[1]}, nil)
	}
	if err = c.pointer(params{"phase": "move", "target": p}); err != nil {
		return err
	}
	t, err = c.tree()
	if err != nil {
		return err
	}
	now, err := c.prepare(t, args[0], mode)
	if err != nil {
		return err
	}
	if p != now {
		return errors.New("点击目标在指针移动期间发生变化，请重新执行 boss snapshot。")
	}
	if err = c.pointer(params{"phase": "press"}); err != nil {
		return err
	}
	for _, kind := range []string{"mousePressed", "mouseReleased"} {
		if err = c.mouse(kind, p, params{"button": "left", "clickCount": 1}); err != nil {
			return err
		}
	}
	return nil
}

func (c *client) viewport() (point, error) {
	var metrics struct {
		CSSVisualViewport struct{ ClientWidth, ClientHeight float64 }
	}
	err := c.call("Page.getLayoutMetrics", nil, &metrics)
	vp := metrics.CSSVisualViewport
	return point{vp.ClientWidth, vp.ClientHeight}, err
}

func (c *client) endpoints(args []string) ([2]point, error) {
	var pts [2]point
	if strings.HasPrefix(args[0], "[") || strings.HasPrefix(args[1], "[") {
		vp, err := c.viewport()
		if err != nil {
			return pts, err
		}
		for i, arg := range args {
			var xy []*float64
			if json.Unmarshal([]byte(arg), &xy) != nil || len(xy) != 2 || xy[0] == nil || xy[1] == nil {
				return pts, errors.New("拖拽需要两个 [x,y] 坐标")
			}
			p := point{*xy[0], *xy[1]}
			if p.X < 0 || p.Y < 0 || p.X >= vp.X || p.Y >= vp.Y {
				return pts, fmt.Errorf("拖拽坐标超出视口 %s", arg)
			}
			pts[i] = p
		}
		return pts, nil
	}
	t, err := c.tree()
	if err != nil {
		return pts, err
	}
	for i, ref := range args {
		pts[i], err = c.prepare(t, ref, "drag")
		if err != nil {
			return pts, err
		}
	}
	return pts, nil
}

func (c *client) drag(args []string) (err error) {
	pts, err := c.endpoints(args)
	if err != nil {
		return err
	}
	start, end := pts[0], pts[1]
	if start == end {
		return errors.New("拖拽起点和终点相同")
	}
	if err = c.pointer(params{"phase": "move", "target": start}); err != nil {
		return err
	}
	checked, err := c.endpoints(args)
	if err != nil {
		return err
	}
	if pts != checked {
		return errors.New("拖拽目标在指针移动期间发生变化，请重新执行 boss snapshot。")
	}
	if err = c.mouse("mouseMoved", start, params{}); err != nil {
		return err
	}
	if err = c.pointer(params{"phase": "press"}); err != nil {
		return err
	}
	if err = c.mouse("mousePressed", start, params{"button": "left", "buttons": 1, "clickCount": 1}); err != nil {
		return err
	}
	p := start
	defer func() {
		err = errors.Join(err, c.mouse("mouseReleased", p, params{"button": "left", "buttons": 0, "clickCount": 1}))
	}()
	for i := 1; i <= 8; i++ {
		next := point{start.X + (end.X-start.X)*float64(i)/8, start.Y + (end.Y-start.Y)*float64(i)/8}
		if err = c.pointer(params{"phase": "drag", "origin": start, "target": next, "last": i == 8}); err != nil {
			return err
		}
		p = next
		if err = c.mouse("mouseMoved", p, params{"button": "left", "buttons": 1}); err != nil {
			return err
		}
	}
	return nil
}

func (c *client) scroll(delta int) error {
	vp, err := c.viewport()
	if err != nil {
		return err
	}
	p := point{vp.X / 2, vp.Y / 2}
	if err = c.pointer(params{"phase": "move", "target": p}); err != nil {
		return err
	}
	if err = c.pointer(params{"phase": "scroll", "deltaY": delta}); err != nil {
		return err
	}
	if err := c.mouse("mouseWheel", p, params{"deltaX": 0, "deltaY": delta}); err != nil {
		return err
	}
	// CDP acknowledges the wheel before Chromium commits the resulting scroll.
	// Cross a paint boundary before reading the tree, even at the scroll limit.
	var response struct{ ExceptionDetails *exception }
	if err := c.call("Runtime.evaluate", params{
		"uniqueContextId": c.pointerWorld,
		"expression":      "new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))",
		"awaitPromise":    true,
	}, &response); err != nil {
		return err
	}
	if response.ExceptionDetails != nil {
		return response.ExceptionDetails
	}
	return nil
}

func (c *client) press(key string) error {
	keys := map[string]int{"Enter": 13, "Tab": 9, "Escape": 27, "Backspace": 8, "ArrowDown": 40, "ArrowUp": 38, "ArrowLeft": 37, "ArrowRight": 39, "Delete": 46, "Home": 36, "End": 35}
	code, ok := keys[key]
	if !ok {
		return errors.New("支持的按键 Enter, Tab, Escape, Backspace, ArrowDown, ArrowUp, ArrowLeft, ArrowRight, Delete, Home, End")
	}
	for _, kind := range []string{"keyDown", "keyUp"} {
		event := params{"type": kind, "key": key, "code": key, "windowsVirtualKeyCode": code}
		if key == "Enter" && kind == "keyDown" {
			event["text"] = "\r"
		}
		if err := c.call("Input.dispatchKeyEvent", event, nil); err != nil {
			return err
		}
	}
	return nil
}
