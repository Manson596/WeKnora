package handler

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/Tencent/WeKnora/internal/application/service"
)

func TestCustomMarketplace_ScanSkillsAndPackBundle(t *testing.T) {
	gin.SetMode(gin.TestMode)
	root := t.TempDir()

	// 1. Directory-based skill with SKILL.md, manifest.json, icon.svg, scripts/
	skillDir := filepath.Join(root, "skills", "agri-workflow")
	if err := os.MkdirAll(filepath.Join(skillDir, "scripts"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(skillDir, "SKILL.md"), []byte("---\nname: agri-operation-workflow\ndescription: \"Farming workflow\"\nversion: \"1.2.0\"\n---\n# Body\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(skillDir, "manifest.json"), []byte(`{"title":"农事作业流","category":"农业生产","featured":true,"order":1}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(skillDir, "icon.svg"), []byte(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>`), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(skillDir, "scripts", "run.py"), []byte("print('ok')\n"), 0o644); err != nil {
		t.Fatal(err)
	}

	// 2. Zip-based skill
	var zipBuf bytes.Buffer
	zw := zip.NewWriter(&zipBuf)
	f, _ := zw.Create("SKILL.md")
	_, _ = f.Write([]byte("---\nname: pdf-toolkit\ndescription: \"PDF helper\"\n---\n"))
	_ = zw.Close()
	if err := os.WriteFile(filepath.Join(root, "skills", "pdf-toolkit.zip"), zipBuf.Bytes(), 0o644); err != nil {
		t.Fatal(err)
	}

	h := NewCustomMarketplaceHandler(root)
	r := gin.New()
	r.GET("/marketplace/skills", h.ListSkills)
	r.GET("/marketplace/skills/:id/detail", h.GetSkillDetail)
	r.GET("/marketplace/skills/:id/bundle", h.DownloadSkillBundle)

	// List skills
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/marketplace/skills", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var resp struct {
		Success bool                   `json:"success"`
		Data    []MarketplaceSkillItem `json:"data"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	if len(resp.Data) != 2 {
		t.Fatalf("expected 2 skills, got %d", len(resp.Data))
	}
	if resp.Data[0].ID != "agri-workflow" || !resp.Data[0].Featured || !resp.Data[0].HasScripts {
		t.Fatalf("unexpected first skill: %+v", resp.Data[0])
	}
	if !strings.HasPrefix(resp.Data[0].IconDataURL, "data:image/svg+xml;base64,") {
		t.Fatalf("expected inline svg data url, got %q", resp.Data[0].IconDataURL)
	}
	if resp.Data[1].ID != "pdf-toolkit" || resp.Data[1].SourceKind != "zip" {
		t.Fatalf("unexpected second skill: %+v", resp.Data[1])
	}

	// Download packed bundle for directory skill: manifest.json & icon.svg must be excluded
	recBundle := httptest.NewRecorder()
	r.ServeHTTP(recBundle, httptest.NewRequest(http.MethodGet, "/marketplace/skills/agri-workflow/bundle", nil))
	if recBundle.Code != http.StatusOK {
		t.Fatalf("expected 200 bundle, got %d", recBundle.Code)
	}
	zr, err := zip.NewReader(bytes.NewReader(recBundle.Body.Bytes()), int64(recBundle.Body.Len()))
	if err != nil {
		t.Fatalf("invalid zip returned: %v", err)
	}
	found := map[string]bool{}
	for _, zf := range zr.File {
		found[zf.Name] = true
	}
	if !found["SKILL.md"] || !found["scripts/run.py"] {
		t.Fatalf("expected SKILL.md and scripts/run.py in bundle, got %+v", found)
	}
	if found["manifest.json"] || found["icon.svg"] {
		t.Fatalf("market metadata should be stripped from bundle, got %+v", found)
	}

	// Skill detail returns stripped SKILL.md markdown and file list
	recDetail := httptest.NewRecorder()
	r.ServeHTTP(recDetail, httptest.NewRequest(http.MethodGet, "/marketplace/skills/agri-workflow/detail", nil))
	if recDetail.Code != http.StatusOK {
		t.Fatalf("expected 200 detail, got %d: %s", recDetail.Code, recDetail.Body.String())
	}
	var detailResp struct {
		Success bool                   `json:"success"`
		Data    MarketplaceSkillDetail `json:"data"`
	}
	if err := json.Unmarshal(recDetail.Body.Bytes(), &detailResp); err != nil {
		t.Fatal(err)
	}
	if strings.HasPrefix(detailResp.Data.Markdown, "---") || !strings.Contains(detailResp.Data.Markdown, "# Body") {
		t.Fatalf("unexpected detail markdown: %q", detailResp.Data.Markdown)
	}
	if len(detailResp.Data.Files) != 2 {
		t.Fatalf("expected 2 bundle files, got %+v", detailResp.Data.Files)
	}
}

func TestCustomMarketplace_ScanMCP(t *testing.T) {
	gin.SetMode(gin.TestMode)
	root := t.TempDir()
	mcpDir := filepath.Join(root, "mcp")
	if err := os.MkdirAll(mcpDir, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(mcpDir, "sono-mcp.json"), []byte(`{
		"title": "SONO 农事数据",
		"name": "SONO-MCP",
		"description": "农业数据查询服务",
		"category": "农业物联网",
		"featured": true,
		"transport_type": "http-streamable",
		"url": "https://mcp.example.com/mcp"
	}`), 0o644); err != nil {
		t.Fatal(err)
	}

	h := NewCustomMarketplaceHandler(root)
	r := gin.New()
	r.GET("/marketplace/mcp", h.ListMCP)

	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/marketplace/mcp", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var resp struct {
		Success bool                 `json:"success"`
		Data    []MarketplaceMCPItem `json:"data"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	if len(resp.Data) != 1 || resp.Data[0].Name != "SONO-MCP" || resp.Data[0].TransportType != "http-streamable" {
		t.Fatalf("unexpected mcp list: %+v", resp.Data)
	}
}

func TestCustomMarketplace_RepoCatalogPassesOfficialSkillBundleParser(t *testing.T) {
	repoMarket := filepath.Join("..", "..", "marketplace")
	if st, err := os.Stat(repoMarket); err != nil || !st.IsDir() {
		t.Skip("repo marketplace directory not present")
	}

	h := NewCustomMarketplaceHandler(repoMarket)
	skills, err := h.scanSkills()
	if err != nil {
		t.Fatalf("scanSkills failed: %v", err)
	}
	if len(skills) < 20 {
		t.Fatalf("expected at least 20 repo skills, got %d", len(skills))
	}

	for _, item := range skills {
		if item.IconDataURL == "" {
			t.Fatalf("skill %s missing icon data URL", item.ID)
		}
		archive, err := packSkillDirToZip(filepath.Join(repoMarket, "skills", item.ID))
		if err != nil {
			t.Fatalf("packSkillDirToZip(%s) failed: %v", item.ID, err)
		}
		bundle, err := service.ParseSkillBundle(archive)
		if err != nil {
			t.Fatalf("official ParseSkillBundle rejected skill %s: %v", item.ID, err)
		}
		if bundle.Name != item.SkillName {
			t.Fatalf("skill %s name mismatch: manifest=%q parsed=%q", item.ID, item.SkillName, bundle.Name)
		}
	}

	mcps, err := h.scanMCP()
	if err != nil {
		t.Fatalf("scanMCP failed: %v", err)
	}
	if len(mcps) < 20 {
		t.Fatalf("expected at least 20 repo MCP services, got %d", len(mcps))
	}
	for _, item := range mcps {
		if item.IconDataURL == "" {
			t.Fatalf("mcp %s missing icon data URL", item.ID)
		}
		if item.Name == "" || item.TransportType == "" {
			t.Fatalf("mcp %s missing required fields: %+v", item.ID, item)
		}
	}
}
