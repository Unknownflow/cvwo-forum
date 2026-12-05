// regression-host is test infrastructure, never the production server.
package main

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/cvwo_assignment/backend/internal/router"
	"github.com/cvwo_assignment/backend/internal/testsupport"
)

func run() (result error) {
	build := flag.String("build", "", "absolute built React directory")
	owner := flag.String("owner", "", "unique disposable database owner")
	flag.Parse()
	if !filepath.IsAbs(*build) {
		return fmt.Errorf("an absolute test frontend build directory is required")
	}
	if _, err := os.Stat(filepath.Join(*build, "index.html")); err != nil {
		return fmt.Errorf("built React index.html is required: %w", err)
	}
	testsupport.ConfigureEnvironment()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	// EOF also stops the host when its runner dies, including on Windows.
	go func() { scanner := bufio.NewScanner(os.Stdin); scanner.Scan(); stop() }()
	startup, cancel := context.WithTimeout(ctx, 90*time.Second)
	defer cancel()
	db, err := testsupport.StartDatabase(startup, *owner)
	if err != nil {
		return err
	}
	defer func() {
		if err := db.Close(); err != nil {
			result = errors.Join(result, fmt.Errorf("regression cleanup: %w", err))
		}
	}()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return err
	}
	mux := http.NewServeMux()
	mux.Handle("/api/", http.StripPrefix("/api", router.Setup(db.Conn)))
	files := http.FileServer(http.Dir(*build))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		path := filepath.Join(*build, filepath.FromSlash(filepath.Clean("/"+r.URL.Path)))
		if info, err := os.Stat(path); err == nil && !info.IsDir() {
			files.ServeHTTP(w, r)
			return
		}
		http.ServeFile(w, r, filepath.Join(*build, "index.html"))
	})
	server := &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	failed := make(chan error, 1)
	go func() { failed <- server.Serve(listener) }()
	// Readiness is observable: both the real API and built HTML must respond.
	client := &http.Client{Timeout: 5 * time.Second}
	url := "http://" + listener.Addr().String()
	for _, path := range []string{"/api/", "/register"} {
		response, err := client.Get(url + path)
		if err != nil {
			_ = server.Close()
			return fmt.Errorf("test app readiness: %w", err)
		}
		response.Body.Close()
		if response.StatusCode != http.StatusOK {
			_ = server.Close()
			return fmt.Errorf("test app readiness %s: %d", path, response.StatusCode)
		}
	}
	if err := json.NewEncoder(os.Stdout).Encode(map[string]string{"regressionReady": url}); err != nil {
		_ = server.Close()
		return err
	}
	select {
	case <-ctx.Done():
	case err := <-failed:
		if err != http.ErrServerClosed {
			return err
		}
	}
	shutdown, finish := context.WithTimeout(context.Background(), 10*time.Second)
	defer finish()
	return server.Shutdown(shutdown)
}

func main() {
	if err := run(); err != nil {
		log.Printf("regression infrastructure: %v", err)
		os.Exit(1)
	}
}
