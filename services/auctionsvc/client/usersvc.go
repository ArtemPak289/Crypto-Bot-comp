package client

import "auction-system/shared"

type UserClient struct {
	http *shared.HTTPClient
}

func NewUserClient(baseURL, internalToken string) *UserClient {
	return &UserClient{http: shared.NewHTTPClient(baseURL, internalToken)}
}

func (c *UserClient) Validate(token string) (*shared.UserContext, error) {
	var ctx shared.UserContext
	err := c.http.DoJSON("POST", "/auth/validate", nil, map[string]string{
		"Authorization": "Bearer " + token,
	}, &ctx)
	return &ctx, err
}

func (c *UserClient) Lock(userID string, amount int64) error {
	return c.http.DoJSON("POST", "/internal/wallet/lock", map[string]any{
		"userId": userID,
		"amount": amount,
	}, nil, nil)
}

func (c *UserClient) Unlock(userID string, amount int64) error {
	return c.http.DoJSON("POST", "/internal/wallet/unlock", map[string]any{
		"userId": userID,
		"amount": amount,
	}, nil, nil)
}

func (c *UserClient) Consume(userID string, amount int64) error {
	return c.http.DoJSON("POST", "/internal/wallet/consume", map[string]any{
		"userId": userID,
		"amount": amount,
	}, nil, nil)
}

func (c *UserClient) RoleIsAdmin(user *shared.UserContext) bool {
	return user != nil && user.Role == "admin"
}
