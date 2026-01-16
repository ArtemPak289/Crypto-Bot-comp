package shared

import (
	"errors"
	"strings"
)

// ExtractBearer returns token string without "Bearer ".
func ExtractBearer(header string) (string, error) {
	if header == "" {
		return "", errors.New("missing auth header")
	}
	if !strings.HasPrefix(strings.ToLower(header), "bearer ") {
		return "", errors.New("expected Bearer token")
	}
	token := strings.TrimSpace(header[7:])
	if token == "" {
		return "", errors.New("empty token")
	}
	return token, nil
}

type UserContext struct {
	ID    string `json:"id"`
	Role  string `json:"role"`
	Name  string `json:"username"`
	Token string `json:"token"`
}
