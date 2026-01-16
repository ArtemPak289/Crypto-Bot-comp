package server

import (
	"context"
	"net/http"
	"strings"

	"auction-system/shared"
	"auction-system/usersvc/config"
	"auction-system/usersvc/model"
	"auction-system/usersvc/store"

	"github.com/go-chi/chi/v5"
)

type ctxKey string

const userCtxKey ctxKey = "user"

type Server struct {
	cfg   config.Config
	store *store.Store
}

func New(cfg config.Config, st *store.Store) *Server {
	return &Server{cfg: cfg, store: st}
}

func (s *Server) Router() http.Handler {
	r := chi.NewRouter()
	r.Get("/health", func(w http.ResponseWriter, _ *http.Request) {
		shared.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	r.Post("/auth/validate", s.handleValidate)
	r.Post("/users", s.handleCreateUser)

	r.Group(func(pr chi.Router) {
		pr.Use(s.authMiddleware)
		pr.Post("/users/{id}/deposit", s.handleDeposit)
		pr.Get("/users/{id}/portfolio", s.handlePortfolio)
	})

	r.Group(func(pr chi.Router) {
		pr.Use(s.internalMiddleware)
		pr.Post("/internal/wallet/lock", s.handleLock)
		pr.Post("/internal/wallet/unlock", s.handleUnlock)
		pr.Post("/internal/wallet/consume", s.handleConsume)
		pr.Get("/internal/users/{id}", s.handleGetUser)
	})

	return r
}

func (s *Server) authMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token, err := shared.ExtractBearer(r.Header.Get("Authorization"))
		if err != nil {
			shared.WriteError(w, http.StatusUnauthorized, err.Error())
			return
		}
		user, err := s.store.FindByAPIKey(r.Context(), token)
		if err != nil {
			shared.WriteError(w, http.StatusUnauthorized, "invalid token")
			return
		}
		ctx := context.WithValue(r.Context(), userCtxKey, user)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (s *Server) internalMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.cfg.InternalToken != "" {
			if r.Header.Get("X-Internal-Token") != s.cfg.InternalToken {
				shared.WriteError(w, http.StatusForbidden, "internal token required")
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) handleValidate(w http.ResponseWriter, r *http.Request) {
	token, err := shared.ExtractBearer(r.Header.Get("Authorization"))
	if err != nil {
		shared.WriteError(w, http.StatusUnauthorized, err.Error())
		return
	}
	user, err := s.store.FindByAPIKey(r.Context(), token)
	if err != nil {
		shared.WriteError(w, http.StatusUnauthorized, "invalid token")
		return
	}
	shared.WriteJSON(w, http.StatusOK, shared.UserContext{
		ID:    user.ID.Hex(),
		Role:  string(user.Role),
		Name:  user.Username,
		Token: token,
	})
}

func (s *Server) handleCreateUser(w http.ResponseWriter, r *http.Request) {
	type payload struct {
		Username        string `json:"username"`
		Role            string `json:"role"`
		InitialBalance  int64  `json:"initialBalance"`
		AdminTokenGuard string `json:"-"`
	}
	var body payload
	if err := decode(r, &body); err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	role := model.Role(body.Role)
	if role == "" {
		role = model.RoleBidder
	}
	if role == model.RoleAdmin && s.cfg.AdminToken != "" && r.Header.Get("X-Admin-Token") != s.cfg.AdminToken {
		shared.WriteError(w, http.StatusForbidden, "admin token required to create admin")
		return
	}
	user, err := s.store.CreateUser(r.Context(), strings.TrimSpace(body.Username), role, body.InitialBalance)
	if err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	shared.WriteJSON(w, http.StatusCreated, user)
}

func (s *Server) handleDeposit(w http.ResponseWriter, r *http.Request) {
	type payload struct {
		Amount int64 `json:"amount"`
	}
	var body payload
	if err := decode(r, &body); err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	user := r.Context().Value(userCtxKey).(*model.User)
	targetID := chi.URLParam(r, "id")
	if user.Role != model.RoleAdmin && user.ID.Hex() != targetID {
		shared.WriteError(w, http.StatusForbidden, "not allowed")
		return
	}
	updated, err := s.store.Deposit(r.Context(), targetID, body.Amount)
	if err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	shared.WriteJSON(w, http.StatusOK, updated)
}

func (s *Server) handlePortfolio(w http.ResponseWriter, r *http.Request) {
	user := r.Context().Value(userCtxKey).(*model.User)
	targetID := chi.URLParam(r, "id")
	if user.Role != model.RoleAdmin && user.ID.Hex() != targetID {
		shared.WriteError(w, http.StatusForbidden, "not allowed")
		return
	}
	p, err := s.store.Portfolio(r.Context(), targetID)
	if err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	shared.WriteJSON(w, http.StatusOK, p)
}

func (s *Server) handleLock(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UserID string `json:"userId"`
		Amount int64  `json:"amount"`
	}
	if err := decode(r, &body); err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	u, err := s.store.LockFunds(r.Context(), body.UserID, body.Amount)
	if err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	shared.WriteJSON(w, http.StatusOK, u)
}

func (s *Server) handleUnlock(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UserID string `json:"userId"`
		Amount int64  `json:"amount"`
	}
	if err := decode(r, &body); err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	u, err := s.store.UnlockFunds(r.Context(), body.UserID, body.Amount)
	if err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	shared.WriteJSON(w, http.StatusOK, u)
}

func (s *Server) handleConsume(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UserID string `json:"userId"`
		Amount int64  `json:"amount"`
	}
	if err := decode(r, &body); err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	u, err := s.store.ConsumeLocked(r.Context(), body.UserID, body.Amount)
	if err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	shared.WriteJSON(w, http.StatusOK, u)
}

func (s *Server) handleGetUser(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	u, err := s.store.FindByID(r.Context(), id)
	if err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	shared.WriteJSON(w, http.StatusOK, u)
}
