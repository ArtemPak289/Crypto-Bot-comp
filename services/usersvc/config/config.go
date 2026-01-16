package config

import "os"

type Config struct {
	Port          string
	MongoURI      string
	Database      string
	InternalToken string
	AdminToken    string
}

func Load() Config {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8081"
	}
	db := os.Getenv("MONGO_DB")
	if db == "" {
		db = "usersvc"
	}
	return Config{
		Port:          port,
		MongoURI:      getenv("MONGO_URI", "mongodb://localhost:27017/?replicaSet=rs0"),
		Database:      db,
		InternalToken: os.Getenv("INTERNAL_TOKEN"),
		AdminToken:    os.Getenv("ADMIN_TOKEN"),
	}
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
