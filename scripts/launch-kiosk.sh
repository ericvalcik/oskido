#!/bin/bash

# oskido Kiosk Mode Launcher
# Launches oskido in full-screen kiosk mode using the Chromium browser.
#
# Usage: launch-kiosk.sh [url]   (default: a local `bun run preview`)

URL="${1:-http://localhost:4173}"

# Launch Chromium in kiosk mode with proper flags for Raspberry Pi
chromium-browser --noerrdialogs --disable-infobars --disable-pinch --overscroll-history-navigation=0 --kiosk "$URL"
