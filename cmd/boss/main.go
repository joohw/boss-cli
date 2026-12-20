package main

import (
	_ "embed"
	"errors"
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"
)

//go:embed help.txt
var help string

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, "[boss]", err)
		os.Exit(1)
	}
}

func run(argv []string) error {
	if len(argv) == 0 || argv[0] == "help" || argv[0] == "--help" || argv[0] == "-h" {
		fmt.Print(help)
		return nil
	}
	cmd, args := argv[0], argv[1:]
	if len(args) == 1 && (cmd == "--extension-resolve" || cmd == "--extension-check") {
		return runUpdater(args[0], cmd == "--extension-check")
	}
	arity := map[string]int{"snapshot": 0, "open": 1, "click": 1, "drag": 2, "fill": 2, "press": 1, "scroll": 1}
	if count, ok := arity[cmd]; !ok || len(args) != count {
		return errors.New("命令或参数错误。\n" + help)
	}
	var distance int
	switch cmd {
	case "open":
		u, err := url.Parse(args[0])
		if err != nil || u.Hostname() == "" || (u.Scheme != "http" && u.Scheme != "https") {
			return errors.New("仅支持 HTTP 或 HTTPS 网址。")
		}
	case "scroll":
		n, err := strconv.Atoi(args[0])
		if err != nil || strings.HasPrefix(args[0], "+") {
			return errors.New("滚动距离必须为整数。")
		}
		distance = n
	}
	c, err := connect()
	if err != nil {
		return err
	}
	defer c.ws.Close()
	switch cmd {
	case "open":
		err = c.navigate(args[0])
	case "click", "fill":
		err = c.act(cmd, args)
	case "drag":
		err = c.drag(args)
	case "press":
		err = c.press(args[0])
	case "scroll":
		err = c.scroll(distance)
	}
	if err != nil {
		return err
	}
	t, err := c.tree()
	if err != nil {
		return err
	}
	_, err = fmt.Println(t.text)
	return err
}
