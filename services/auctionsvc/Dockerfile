FROM golang:1.21-alpine AS builder
WORKDIR /app

COPY go.work ./
COPY services ./services
COPY pkg/shared ./pkg/shared

WORKDIR /app/services/auctionsvc
RUN go mod tidy
RUN CGO_ENABLED=0 GOOS=linux go build -o /bin/auctionsvc .

FROM alpine:3.19
WORKDIR /app
COPY --from=builder /bin/auctionsvc /app/auctionsvc
EXPOSE 8080
ENTRYPOINT ["/app/auctionsvc"]
