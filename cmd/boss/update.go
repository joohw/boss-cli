package main

import (
	"crypto"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"time"
)

const extensionURL = "https://downloads.boss-cli.com/extension/v1/"
const bundleLimit = 2 << 20

var versionPattern = regexp.MustCompile("^[0-9]+[.][0-9]+[.][0-9]+$")
var filenamePattern = regexp.MustCompile("^[a-z0-9_-]+[.](js|json|html|css)$")

type manifest struct {
	Version, Key    string
	ManifestVersion int `json:"manifest_version"`
}
type bundle struct {
	Files     map[string]string
	Signature string
}

func version(s string) (uint64, error) {
	invalid := fmt.Errorf("无效扩展版本 %q", s)
	if !versionPattern.MatchString(s) {
		return 0, invalid
	}
	var v uint64
	for _, p := range strings.Split(s, ".") {
		n, err := strconv.ParseUint(p, 10, 16)
		if err != nil || strconv.FormatUint(n, 10) != p {
			return 0, invalid
		}
		v = v<<16 | n
	}
	if v == 0 {
		return 0, invalid
	}
	return v, nil
}

func validateFiles(files map[string]string) error {
	for name := range files {
		if !filenamePattern.MatchString(name) {
			return fmt.Errorf("无效扩展文件名 %q", name)
		}
	}
	for _, name := range []string{"manifest.json", "background.js", "page-guard.js", "request-rules.js", "popup.html", "popup.js", "popup.css", "newtab.html", "newtab.js", "newtab.css"} {
		if files[name] == "" {
			return fmt.Errorf("扩展缺少 %s", name)
		}
	}
	return nil
}

func (b bundle) verify(key, expected string) error {
	if err := validateFiles(b.Files); err != nil {
		return err
	}
	der, err := base64.StdEncoding.DecodeString(key)
	if err != nil {
		return err
	}
	pk, err := x509.ParsePKIXPublicKey(der)
	if err != nil {
		return err
	}
	rsaKey, ok := pk.(*rsa.PublicKey)
	if !ok {
		return errors.New("需要 RSA 扩展公钥")
	}
	signature, err := base64.StdEncoding.DecodeString(b.Signature)
	if err != nil {
		return err
	}
	sum := sha256.Sum256(compactJSON(b.Files))
	if err = rsa.VerifyPKCS1v15(rsaKey, crypto.SHA256, sum[:], signature); err != nil {
		return fmt.Errorf("扩展签名无效: %w", err)
	}
	var m manifest
	if err = json.Unmarshal([]byte(b.Files["manifest.json"]), &m); err != nil {
		return err
	}
	if m.Version != expected || m.Key != key || m.ManifestVersion != 3 {
		return fmt.Errorf("扩展身份或版本不匹配 %s", expected)
	}
	return nil
}

func readBundle(dir string) (bundle, error) {
	b := bundle{Files: map[string]string{}}
	entries, err := os.ReadDir(dir)
	if err != nil {
		return b, err
	}
	for _, e := range entries {
		name := e.Name()
		if name == "README.md" {
			continue
		}
		if !e.Type().IsRegular() || (name != "signature" && !filenamePattern.MatchString(name)) {
			return b, fmt.Errorf("无效扩展文件 %s", name)
		}
		data, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			return b, err
		}
		if name == "signature" {
			b.Signature = string(data)
		} else {
			b.Files[name] = string(data)
		}
	}
	return b, nil
}

func download(filename string, limit int64) ([]byte, error) {
	client := http.Client{Timeout: 15 * time.Second, CheckRedirect: rejectRedirect}
	resp, err := client.Get(extensionURL + filename)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("%s: %s", filename, resp.Status)
	}
	b, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(b)) > limit {
		return nil, fmt.Errorf("%s 超出大小限制", filename)
	}
	return b, nil
}

type fetchFile func(string, int64) ([]byte, error)

func update(builtin, data string, check bool, get fetchFile) (string, error) {
	raw, err := os.ReadFile(filepath.Join(builtin, "manifest.json"))
	if err != nil {
		return "", err
	}
	var m manifest
	if err = json.Unmarshal(raw, &m); err != nil {
		return "", err
	}
	active, current := m.Version, builtin
	highest, err := version(active)
	if err != nil {
		return "", err
	}
	if err = os.MkdirAll(data, 0700); err != nil {
		return "", err
	}
	entries, err := os.ReadDir(data)
	if err != nil {
		return "", err
	}
	for _, e := range entries {
		name := e.Name()
		if !versionPattern.MatchString(name) {
			continue
		}
		v, err := version(name)
		if err != nil {
			return "", err
		}
		if v > highest {
			if !e.IsDir() || e.Type()&os.ModeSymlink != 0 {
				return "", fmt.Errorf("无效扩展目录 %s", name)
			}
			highest, active, current = v, name, filepath.Join(data, name)
		}
	}
	if !check {
		b, err := readBundle(current)
		if err != nil {
			return "", err
		}
		if active == m.Version {
			err = validateFiles(b.Files)
		} else {
			err = b.verify(m.Key, active)
		}
		if err != nil {
			return "", fmt.Errorf("%s: %w", current, err)
		}
		return current, nil
	}
	raw, err = get("latest.txt", 64)
	if err != nil {
		return "", err
	}
	latest := strings.TrimSpace(string(raw))
	v, err := version(latest)
	if err != nil {
		return "", err
	}
	if v <= highest {
		return "", nil
	}
	raw, err = get(latest+".json", bundleLimit)
	if err != nil {
		return "", err
	}
	var b bundle
	if err = json.Unmarshal(raw, &b); err != nil {
		return "", err
	}
	if err = b.verify(m.Key, latest); err != nil {
		return "", fmt.Errorf("%s: %w", latest, err)
	}
	// Only a verified, fully written version is visible at the next launch.
	stage, err := os.MkdirTemp(data, ".stage-")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(stage)
	b.Files["signature"] = b.Signature
	for name, body := range b.Files {
		if err = os.WriteFile(filepath.Join(stage, name), []byte(body), 0600); err != nil {
			return "", err
		}
	}
	return "", os.Rename(stage, filepath.Join(data, latest))
}

func runUpdater(data string, check bool) error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	root := filepath.Dir(filepath.Dir(exe))
	if runtime.GOOS == "darwin" {
		root = filepath.Join(root, "Resources")
	}
	dir, err := update(filepath.Join(root, "extension"), data, check, download)
	if !check && err == nil {
		_, err = fmt.Print(dir)
	}
	if check && err != nil {
		f, logErr := os.OpenFile(filepath.Join(data, "update.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
		if logErr != nil {
			return errors.Join(err, logErr)
		}
		_, logErr = fmt.Fprintln(f, time.Now().UTC().Format(time.RFC3339), err)
		return errors.Join(err, logErr, f.Close())
	}
	return err
}
