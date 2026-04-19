# Stream Manager

A simple Next.js app to manage RTMP restreaming via ffmpeg. Add/remove channels through a web UI instead of running ffmpeg commands manually.

## Features

- Add/edit/remove streaming channels through a web UI
- Start/stop each stream individually
- Live status (idle / starting / running / error)
- Tail ffmpeg logs per channel from the browser
- Persists config in SQLite (`./data/channels.db`)
- Uses `-c:v copy` by default (no CPU-heavy re-encoding)
- Auto-reconnect on HLS source drops

## Setup on your VPS

### 1. Install Node.js 20+ (if not already)

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs build-essential
```

`build-essential` is needed for `better-sqlite3` to compile.

### 2. Copy the project to your VPS

```bash
scp -r stream-manager root@74.208.198.159:/opt/
```

### 3. Install & build

```bash
cd /opt/stream-manager
npm install
npm run build
```

### 4. Run it

Quick test:

```bash
npm start
```

Then open `http://74.208.198.159:3000`

### 5. Run as a service (systemd)

Copy the provided unit file and enable it:

```bash
sudo cp stream-manager.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now stream-manager
sudo systemctl status stream-manager
```

## Usage

1. Open the web UI
2. Click **Add Channel**, fill in:
   - **Name**: `a2cnn`
   - **Source URL**: `https://tv.a2news.com/live/smil:a2cnnweb.stream.smil/playlist.m3u8`
   - **RTMP Destination**: `rtmp://74.208.198.159/live`
   - **Stream Key**: `a2cnn` (anything you want)
   - **Video Codec**: `copy` (faster — no re-encoding) or `libx264` if the source needs transcoding
3. Click **Start**
4. The stream goes to `rtmp://74.208.198.159/live/a2cnn`

### Equivalent to your original command

Your original command:
```
ffmpeg -re -i "https://tv.a2news.com/live/smil:a2cnnweb.stream.smil/playlist.m3u8" \
  -c:v libx264 -preset veryfast -tune zerolatency -c:a aac -f flv rtmp://74.208.198.159/live/stream
```

In the UI, that's just: source URL + RTMP dest + stream key `stream` + video codec `libx264`.

**Tip:** Try video codec `copy` first — if the source is already h264 it'll use ~zero CPU and the RTMP server gets the exact same stream.

## Security

The app has **no authentication** out of the box. Options:

- Only expose it on localhost and use SSH tunneling: `ssh -L 3000:localhost:3000 root@vps`
- Put nginx in front with basic auth
- Firewall port 3000 to your IP only: `sudo ufw allow from YOUR_IP to any port 3000`

## Configuration

Environment variables (optional):

- `FFMPEG_PATH` — path to ffmpeg binary (default: `/usr/bin/ffmpeg`)

## Notes

- Stream state lives in memory, so **restarting the Node process kills all streams**. Systemd will restart them on boot but they won't auto-resume — you need to click Start again (or add an autostart flag; the DB already has the column).
- Logs are kept in memory, last 200 lines per stream.
