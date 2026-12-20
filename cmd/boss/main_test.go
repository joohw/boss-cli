package main

import (
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestTree(t *testing.T) {
	var nodes []axNode
	if err := json.Unmarshal([]byte(`[
 {"nodeId":"1","role":{"value":"RootWebArea"},"childIds":["2","3"]},
 {"nodeId":"2","role":{"value":"StaticText"},"name":{"value":"\ue032\ue038-\ue033\ue036K·\ue032\ue034薪"},"backendDOMNodeId":42},
 {"nodeId":"3","role":{"value":"StaticText"},"name":{"value":"\ue031图标"},"backendDOMNodeId":43}
 ]`), &nodes); err != nil {
		t.Fatal(err)
	}
	page := frame{LoaderID: "test", URL: "https://www.zhipin.com/"}
	boss, err := render(page, nodes)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(boss.text, "17-25K·13薪") || !strings.Contains(boss.text, "\ue031图标") {
		t.Fatal(boss.text)
	}
	page.URL = "https://example.org/"
	other, err := render(page, nodes)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(other.text, nodes[1].name()) {
		t.Fatal(other.text)
	}
	for ref, id := range boss.refs {
		if other.refs[ref] != id {
			t.Fatal("display conversion changed identity")
		}
	}
	if salaryText("\ue031\ue03a元/天") != "09元/天" {
		t.Fatal("invalid salary")
	}
}

func TestStringify(t *testing.T) {
	s := "<&>\"\\\n\u2028\\u2029\u2029"
	want := "[\"<&>\\\"\\\\\\n\u2028\\\\u2029\u2029\",null]"
	if got := string(compactJSON([]any{s, nil})); got != want {
		t.Fatalf("got %q, want %q", got, want)
	}
}

func TestVersion(t *testing.T) {
	for _, s := range []string{"0.0.0", "1.0.65536", "01.2.3", "../1.2.3", "1.0.0-beta", "-1.2.3", ""} {
		if _, err := version(s); err == nil {
			t.Errorf("accepted %q", s)
		}
	}
	a, _ := version("1.0.0")
	b, _ := version("0.65535.65535")
	if a <= b {
		t.Fatal("invalid version order")
	}
}

func TestSignedUpdate(t *testing.T) {
	dir := t.TempDir()
	builtin, data := filepath.Join(dir, "builtin"), filepath.Join(dir, "用户 data")
	if err := os.CopyFS(builtin, os.DirFS("../../extension")); err != nil {
		t.Fatal(err)
	}
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	der, err := x509.MarshalPKIXPublicKey(&key.PublicKey)
	if err != nil {
		t.Fatal(err)
	}
	m := manifest{ManifestVersion: 3, Version: "0.2.9", Key: base64.StdEncoding.EncodeToString(der)}
	if err = os.WriteFile(filepath.Join(builtin, "manifest.json"), compactJSON(m), 0600); err != nil {
		t.Fatal(err)
	}
	resolve := func(want string) {
		t.Helper()
		got, err := update(builtin, data, false, nil)
		if err != nil || got != want {
			t.Fatalf("got %q, %v, want %q", got, err, want)
		}
	}
	resolve(builtin)
	b, err := readBundle(builtin)
	if err != nil {
		t.Fatal(err)
	}
	m.Version = "0.2.10"
	b.Files["manifest.json"] = string(compactJSON(m))
	sum := sha256.Sum256(compactJSON(b.Files))
	sig, err := rsa.SignPKCS1v15(rand.Reader, key, crypto.SHA256, sum[:])
	if err != nil {
		t.Fatal(err)
	}
	b.Signature = base64.StdEncoding.EncodeToString(sig)
	count := 0
	check := func(latest string) error {
		_, err := update(builtin, data, true, func(name string, limit int64) ([]byte, error) {
			if name == "latest.txt" {
				return []byte(latest), nil
			}
			if name != latest+".json" || limit != bundleLimit {
				t.Fatal("unexpected request", name)
			}
			count++
			return json.Marshal(b)
		})
		return err
	}
	if err = check("0.3.0"); err == nil {
		t.Fatal("accepted incorrect version")
	}
	b.Files["bad.js"] = "bad"
	if err = check(m.Version); err == nil {
		t.Fatal("accepted altered download")
	}
	delete(b.Files, "bad.js")
	resolve(builtin)
	if err = check(m.Version); err != nil {
		t.Fatal(err)
	}
	active := filepath.Join(data, m.Version)
	resolve(active)
	count = 0
	for _, v := range []string{m.Version, "0.2.8"} {
		if err = check(v); err != nil || count != 0 {
			t.Fatal("unnecessary download", err)
		}
	}
	if err = os.WriteFile(filepath.Join(active, "background.js"), []byte("tampered"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err = update(builtin, data, false, nil); err == nil {
		t.Fatal("accepted tampered extension")
	}
}
