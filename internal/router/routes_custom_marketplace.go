package router

import (
	"github.com/gin-gonic/gin"
	"github.com/Tencent/WeKnora/internal/handler"
)

// RegisterCustomMarketplaceRoutes mounts read-only directory-scanned skill & MCP
// marketplace endpoints. All actual installations go through official WeKnora APIs.
func RegisterCustomMarketplaceRoutes(r *gin.RouterGroup, g *rbacGuards) {
	h := handler.NewCustomMarketplaceHandler("")
	market := r.Group("/marketplace")
	{
		market.GET("/skills", g.Viewer(), h.ListSkills)
		market.GET("/skills/:id/detail", g.Viewer(), h.GetSkillDetail)
		market.GET("/skills/:id/bundle", g.Viewer(), h.DownloadSkillBundle)
		market.GET("/mcp", g.Viewer(), h.ListMCP)
	}
}
