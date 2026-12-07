# Wind Tunnel Camera

A USB webcam on the Raspberry Pi streams live to YouTube, and the website
embeds that YouTube stream.

## How it works

```
USB webcam ──► Raspberry Pi (windtunnel-5) ──► YouTube Live ──► magmac4.com
 /dev/video0    ffmpeg, run by the              the channel's     /dashboard/closed-return
                wt-camera-stream service        live broadcast    (frontend/components/Webcam.tsx)
```

- **Pi:** `stream-camera.sh` runs ffmpeg, which reads the webcam and sends
  720p video to YouTube using the channel's **stream key**. The systemd
  service `wt-camera-stream` starts it on boot and restarts it if it stops.
- **YouTube:** receives the stream and serves it to viewers, so the Pi sends
  only one stream however many people are watching.
- **Website:** embeds whatever the channel is currently broadcasting, using
  the **channel ID** (`NEXT_PUBLIC_YOUTUBE_CHANNEL_ID`). The website never
  connects to the Pi directly.

| File | Purpose |
|---|---|
| `setup/camera/stream-camera.sh` | The ffmpeg command (camera, resolution, bitrate) |
| `setup/service/wt-camera-stream.service` | Runs the script on boot |
| `/etc/windtunnel-camera-stream.env` (on the Pi, not in git) | `YOUTUBE_STREAM_KEY=...` |
| `frontend/components/Webcam.tsx` | The YouTube embed on the website |

## Is it working?

On the Pi:

```sh
systemctl status wt-camera-stream            # should say "active (running)"
journalctl -u wt-camera-stream -n 50         # recent errors; empty = good
```

Then check **YouTube Studio → Go Live**. Stream health should show the
stream being received.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Service not running / keeps restarting | `journalctl -u wt-camera-stream -n 50` and match the error below. Then `sudo systemctl restart wt-camera-stream`. |
| `No such file or directory` / `/dev/video0` | Camera unplugged or renumbered. Replug it, then run `v4l2-ctl --list-devices` and update `/dev/videoN` in `stream-camera.sh` if it changed. |
| `Device or resource busy` | Another program is using the camera. Find it with `sudo fuser /dev/video0` and stop it. |
| `Connection refused` / `Broken pipe` / I/O error | Pi offline or wrong stream key. Check `ping youtube.com`. If the network is fine, check the key (see below). |
| Service runs, but YouTube shows no stream | The broadcast was ended in Studio. Click **Go Live** in YouTube Studio. |
| YouTube is live, but the website is blank | The broadcast must be **Public** or **Unlisted** with embedding allowed. Also check that the website was built with the right channel ID (see below). |
| Video is very dark or choppy | Turn on the room lights. In low light the camera lowers its frame rate. |
| Pi seems unhealthy | `vcgencmd get_throttled` should be `0x0` (otherwise use a better power supply) and `vcgencmd measure_temp` should be under 80 °C. |

When in doubt: `sudo reboot` the Pi. The service starts by itself.

## Changing things

Apply any change on the Pi with `sudo systemctl restart wt-camera-stream`.

- **New stream key** (key leaked, or a different channel): copy it from
  YouTube Studio → Go Live → Stream settings, then
  `sudo nano /etc/windtunnel-camera-stream.env`.
- **Different YouTube channel:** change the stream key on the Pi *and* the
  channel ID on the website (next item).
- **Website channel ID:** set `NEXT_PUBLIC_YOUTUBE_CHANNEL_ID=UC...` in
  `frontend/.env` on the web server. It's in YouTube Studio → Settings →
  Channel → Advanced settings. The value is baked in at build time, so
  rebuild afterwards: push to `main`, or run `npm run build` and
  `sudo systemctl restart webserver-windtunnel`.
- **Resolution / quality:** edit `-video_size` and `-b:v` in
  `stream-camera.sh`. Use about 2.5 Mbps for 720p. Lower these if the
  internet upload is slow.
- **Show the camera on other pages:** pass `showWebcam` to `<Dashboard>`, as
  in `frontend/app/dashboard/closed-return/page.tsx`.
- **Stop streaming:** `sudo systemctl disable --now wt-camera-stream`.

## Fresh setup (new Pi)

1. Install tools: `sudo apt install -y ffmpeg v4l-utils`
2. Clone this repo to `/home/ventus/Projects/windtunnel`. If you use a
   different user or path, edit the paths in `wt-camera-stream.service`.
3. Save the stream key:
   ```sh
   echo 'YOUTUBE_STREAM_KEY=xxxx-xxxx-xxxx-xxxx-xxxx' | sudo tee /etc/windtunnel-camera-stream.env
   sudo chmod 600 /etc/windtunnel-camera-stream.env
   ```
4. Install and start the service:
   ```sh
   sudo cp setup/service/wt-camera-stream.service /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now wt-camera-stream
   ```
5. In YouTube Studio, click **Go Live** once. Leave the broadcast running;
   don't end it, or the website will lose the stream.

The script uses the Pi 4's hardware video encoder (about 30% of one CPU
core). On a Pi 5, which has no hardware encoder, use the `libx264` line in
the comments of `stream-camera.sh` instead.
