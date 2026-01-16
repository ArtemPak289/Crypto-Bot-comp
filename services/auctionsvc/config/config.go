package config

import (
	"fmt"
	"os"
)

type Config struct {
	Port            string
	MongoURI        string
	Database        string
	UsersvcURL      string
	InternalToken   string
	AdminToken      string
	SchedulerPeriod int64
}

func Load() Config {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	db := os.Getenv("MONGO_DB")
	if db == "" {
		db = "auctionsvc"
	}
	return Config{
		Port:            port,
		MongoURI:        getenv("MONGO_URI", "mongodb://localhost:27017/?replicaSet=rs0"),
		Database:        db,
		UsersvcURL:      getenv("USERSVC_URL", "http://localhost:8081"),
		InternalToken:   os.Getenv("INTERNAL_TOKEN"),
		AdminToken:      os.Getenv("ADMIN_TOKEN"),
		SchedulerPeriod: getInt64("SCHEDULER_INTERVAL_MS", 1000),
	}
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func getInt64(key string, fallback int64) int64 {
	if v := os.Getenv(key); v != "" {
		var out int64
		_, _ = fmt.Sscan(v, &out)
		if out > 0 {
			return out
		}
	}
	return fallback
}
