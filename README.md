# PAJ GPS MCP Server

MCP (Model Context Protocol) server for [PAJ GPS](https://www.paj-gps.de/) tracker devices. Enables Claude Code and other MCP clients to interact with your GPS trackers.

## Tools

| Tool | Description |
|------|-------------|
| `paj-list-devices` | List all GPS tracker devices with capabilities and alarm settings |
| `paj-get-car-devices` | List vehicle-device associations (car, license plate, mileage) |
| `paj-get-positions` | Get last known GPS positions (lat, lng, speed, battery) |
| `paj-get-route-history` | Get route history between two dates |
| `paj-get-alerts` | Get unread alerts (SOS, battery, speed, shock, etc.) |
| `paj-mark-alerts-read` | Mark alerts of a specific type as read |
| `paj-set-alert` | Enable/disable alert types on a device |

## Setup

### 1. Install

```bash
npm install
npm run build
```

### 2. Configure environment

```bash
export PAJ_GPS_EMAIL="your-email@example.com"
export PAJ_GPS_PASSWORD="your-password"
```

### 3. Add to Claude Code

Add to your `~/.claude/settings.json`:

```json
{
  "mcpServers": {
    "paj-gps": {
      "command": "node",
      "args": ["C:/Users/PC-0/Desktop/paj-gps-mcp/dist/index.js"],
      "env": {
        "PAJ_GPS_EMAIL": "your-email",
        "PAJ_GPS_PASSWORD": "your-password"
      }
    }
  }
}
```

## Development

```bash
npm run dev          # Run with tsx (no build needed)
npm test             # Run tests
npm run test:watch   # Watch mode
npm run test:coverage # Coverage report
```

## API Reference

Uses the official PAJ GPS API at `connect.paj-gps.de/api/v1`. Authentication via email/password → bearer token (auto-refreshed every 55 minutes).

## License

MIT
