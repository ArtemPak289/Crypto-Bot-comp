package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"time"

	"auction-system/auctionsvc/client"
	"auction-system/auctionsvc/config"
	"auction-system/auctionsvc/server"
	"auction-system/auctionsvc/service"
	"auction-system/auctionsvc/store"
)

func main() {
	cfg := config.Load()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	st, err := store.New(ctx, cfg.MongoURI, cfg.Database)
	if err != nil {
		log.Fatalf("db connect: %v", err)
	}
	defer st.Close(context.Background())

	userClient := client.NewUserClient(cfg.UsersvcURL, cfg.InternalToken)
	svc := service.New(st, userClient, service.AdminConfig{
		AdminToken:    cfg.AdminToken,
		InternalToken: cfg.InternalToken,
	})
	srv := server.New(cfg, svc, st, userClient)

	httpSrv := &http.Server{
		Addr:    ":" + cfg.Port,
		Handler: srv.Router(),
	}

	go func() {
		log.Printf("auctionsvc listening on %s", httpSrv.Addr)
		if err := httpSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("listen: %v", err)
		}
	}()

	schedCtx, schedCancel := context.WithCancel(context.Background())
	go srv.Scheduler(schedCtx, time.Duration(cfg.SchedulerPeriod)*time.Millisecond)

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt)
	<-stop
	log.Println("shutting down auctionsvc")
	schedCancel()
	shutCtx, cancelShut := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancelShut()
	_ = httpSrv.Shutdown(shutCtx)
}
