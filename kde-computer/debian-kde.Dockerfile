FROM lscr.io/linuxserver/webtop:debian-kde

# Desktop control dependencies + common utilities
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        curl git wget nano python3 xdotool scrot ffmpeg vlc ca-certificates procps iptables \
    && rm -rf /var/lib/apt/lists/*

# agent-desktop (semantic desktop control via AT-SPI). Pinned release.
ARG AGENT_DESKTOP_VERSION=1.4.0
RUN set -eux; \
    arch="$(uname -m)"; \
    case "$arch" in \
      x86_64|amd64) target="x86_64-unknown-linux-gnu" ;; \
      aarch64|arm64) target="aarch64-unknown-linux-gnu" ;; \
      *) echo "unsupported arch: $arch" >&2; exit 1 ;; \
    esac; \
    url="https://github.com/vercel-labs/agent-desktop/releases/download/v${AGENT_DESKTOP_VERSION}/agent-desktop-v${AGENT_DESKTOP_VERSION}-${target}.tar.gz"; \
    tmp="$(mktemp -d)"; \
    curl -fsSL "$url" -o "$tmp/agent-desktop.tar.gz"; \
    tar -xzf "$tmp/agent-desktop.tar.gz" -C "$tmp"; \
    install -m 0755 "$tmp/agent-desktop" /usr/local/bin/agent-desktop; \
    if [ -f "$tmp/agent-desktop-linux-clipboard-owner" ]; then install -m 0755 "$tmp/agent-desktop-linux-clipboard-owner" /usr/local/bin/agent-desktop-linux-clipboard-owner; fi; \
    rm -rf "$tmp"; \
    /usr/local/bin/agent-desktop --version

# Custom control API (installed at build time; started by s6 at container boot)
COPY debian/control-api.py /usr/local/bin/control-api.py
COPY debian/s6-services/control-api /custom-services.d/control-api
COPY debian/custom-cont-init.d/99-fix-kde-session /custom-cont-init.d/99-fix-kde-session
COPY debian/custom-cont-init.d/98-install-tool-memory /custom-cont-init.d/98-install-tool-memory
COPY debian/custom-cont-init.d/96-drop-sudo /custom-cont-init.d/96-drop-sudo
COPY debian/custom-cont-init.d/97-egress-guard /custom-cont-init.d/97-egress-guard
COPY Docs/Tool.md /usr/share/kde-control/Tool.md
COPY debian/tool-memory.py /usr/local/bin/tool-memory
# Normalize line endings (Windows checkouts) so s6/init scripts execute in Linux container.
RUN sed -i 's/\r$//' /usr/local/bin/control-api.py /custom-services.d/control-api /custom-cont-init.d/99-fix-kde-session /custom-cont-init.d/98-install-tool-memory /custom-cont-init.d/96-drop-sudo /custom-cont-init.d/97-egress-guard /usr/local/bin/tool-memory /usr/share/kde-control/Tool.md \
    && chmod 0755 /usr/local/bin/control-api.py /custom-services.d/control-api /custom-cont-init.d/99-fix-kde-session /custom-cont-init.d/98-install-tool-memory /custom-cont-init.d/96-drop-sudo /custom-cont-init.d/97-egress-guard /usr/local/bin/tool-memory

# Selkies web desktop (3000/3001) + control API (8080)
EXPOSE 3000 3001 8080

# Persistent home/config volume (lsio convention)
VOLUME /config