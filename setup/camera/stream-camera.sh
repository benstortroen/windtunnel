#!/bin/sh
set -eu

# Reads YOUTUBE_STREAM_KEY from the environment (see wt-camera-stream.service's
# EnvironmentFile) and pushes the camera to YouTube Live as a single RTMP stream,
# regardless of how many people are watching the website.
#
# Adjust -video_size / -framerate / the /dev/videoX device below to whatever
# `v4l2-ctl --list-devices` and `ffmpeg -f v4l2 -list_formats all -i /dev/video0`
# show the camera actually supports (see setup/camera/README.md).

# -nostats -loglevel warning: keep the journal small on a 24/7 stream, and avoid
# logging the "Output #0 ... to 'rtmp://.../<key>'" line that leaks the stream key.
#
# We use libx264 rather than the Pi's h264_v4l2m2m: the hardware encoder ignored
# -b:v (a mostly static scene came out at ~220 kbps vs 2500k requested), and
# YouTube buffered endlessly / flagged low bitrate. nal-hrd=cbr pads to a real
# constant bitrate; -g/-keyint_min force a keyframe every 2 s as YouTube wants.
# superfast benchmarks at ~2x realtime at 720p30 on a Pi 4.

# Stop the C922 dropping to 15 fps in low light (auto exposure stays on).
v4l2-ctl -d /dev/video0 -c exposure_dynamic_framerate=0 || true

exec ffmpeg -nostdin -nostats -loglevel warning \
    -f v4l2 -input_format mjpeg -video_size 1280x720 -framerate 30 -i /dev/video0 \
    -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 \
    -c:v libx264 -preset superfast -tune zerolatency \
    -b:v 2500k -maxrate 2500k -bufsize 5000k -x264-params nal-hrd=cbr \
    -r 30 -g 60 -keyint_min 60 -sc_threshold 0 -pix_fmt yuv420p \
    -c:a aac -b:a 128k \
    -f flv "rtmp://a.rtmp.youtube.com/live2/${YOUTUBE_STREAM_KEY}"
