# Tester configuration TODO

The application should not assume PostgreSQL/Docker is reachable on `localhost`.

## Backend PostgreSQL

Before starting the backend, replace the placeholders in `.env` or the deployment environment:

- `DB_HOST`
- `DB_PORT`
- `DB_USERNAME`
- `DB_PASSWORD`
- `DB_NAME`
- `DATABASE_URL`

`DATABASE_URL` must point to PostgreSQL reachable from where this backend process runs:

- If PostgreSQL runs in a tester Docker container and the port is published to the tester host, use `tester-host:published-port`.
- If the backend and DB containers share one Docker network, use the Docker Compose service/container name and internal port.
- If the backend runs outside tester's Docker network, do not use `localhost`; use an exposed LAN/IP/host address or an SSH/VPN tunnel.

Example format only:

```dotenv
DATABASE_URL="postgresql://USER:PASSWORD@REACHABLE_HOST:PUBLISHED_PORT/DATABASE?schema=public"
```

Do not commit real credentials.

## Media/Grading server

Replace `MEDIA_BASE_URL` with an address reachable from the backend process:

- Backend running on host: tester/host media server address.
- Backend in Docker: use a host/network address reachable from the backend container, not necessarily `localhost`.

The media-grading-server currently uses SQLite for metadata/jobs; it is not PostgreSQL and should not be conflated with the backend Docker DB.
