#!/data/data/com.termux/files/usr/bin/bash
# CineCode-AI · REA Video (Reverse Engineer Any Video, rea-video) setup for Termux + proot-distro Ubuntu or Ubuntu chroot.
set -uo pipefail

say() { printf '==> %s\n' "$*"; }
ok() { printf '✓ %s\n' "$*"; }
die() { printf '✗ %s\n' "$*" >&2; exit 1; }

HOST=termux
if [ -f /etc/os-release ] && [ -x /usr/bin/apt-get ]; then
    HOST=chroot
    tp=$(sed -n 's/^TracerPid:[[:space:]]*//p' /proc/self/status 2>/dev/null || true)
    if [ -n "$tp" ] && [ "$tp" != 0 ] && grep -qi proot "/proc/$tp/comm" 2>/dev/null; then HOST=proot; fi
fi
[ "$HOST" = proot ] && die "Run rea-video-setup.sh from CineCode-AI's Termux shell (outside proot container)."
RUNTIME="${ANTIGEM_RUNTIME:-$HOST}"
case "$RUNTIME" in
    chroot | termux) ;;
    *) die "Unknown ANTIGEM_RUNTIME '$RUNTIME'" ;;
esac

C="${REA_CONTAINER:-ubuntu}"
IMAGE="${REA_IMAGE:-ubuntu:24.04}"
REPO_ARCHIVE_URL="${REA_VIDEO_ARCHIVE_URL:-https://github.com/shriramnag/cinecode_plugins/archive/refs/heads/main.tar.gz}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ "$RUNTIME" = chroot ]; then
    [ "$(id -u)" = 0 ] || die "Run inside Ubuntu chroot as root"
    U="${ANTIGEM_USER:-${SUDO_USER:-}}"
    UH=""
    [ -n "$U" ] && UH=$(getent passwd "$U" | cut -d: -f6)
    [ -n "$UH" ] || { U=""; UH=/root; }
    export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin DEBIAN_FRONTEND=noninteractive
    ROOTFS=""
    T=/opt/antigem/tools
    SHARE=/opt/antigem/share/cinecode-rea-video
    BIN=/usr/local/bin
else
    P=/data/data/com.termux/files/usr
    H=/data/data/com.termux/files/home
    export PREFIX="$P" PATH="$P/bin:$PATH" TMPDIR="${TMPDIR:-$P/tmp}" DEBIAN_FRONTEND=noninteractive
    ROOTFS="$P/var/lib/proot-distro/containers/$C/rootfs"
    T=/root/tools
    SHARE="$P/share/cinecode-rea-video"
    BIN="$P/bin"
    UH="$H"
fi

KEEP="-o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold"
IN_PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
has_container() { [ -x "$ROOTFS/usr/bin/apt-get" ]; }

inside() {
    if [ "$RUNTIME" = chroot ]; then
        /usr/bin/env -i HOME=/root TERM=dumb LANG=C.UTF-8 DEBIAN_FRONTEND=noninteractive "PATH=$IN_PATH" /bin/bash -c "$1"
        return
    fi
    proot-distro login "$C" --shared-tmp -b "$H:/data/user/0/com.termux/files/home" -- /usr/bin/env -i HOME=/root TERM=dumb LANG=C.UTF-8 \
        DEBIAN_FRONTEND=noninteractive "PATH=$IN_PATH" /bin/bash -c "$1"
}

as_user() {
    if [ "$RUNTIME" = chroot ] && [ -n "${U:-}" ]; then
        runuser -u "$U" -- /usr/bin/env HOME="$UH" LANG=C.UTF-8 "PATH=$PATH" "$@"
    else
        "$@"
    fi
}

step_install() {
    if [ "$RUNTIME" = termux ]; then
        if ! command -v proot-distro >/dev/null 2>&1; then
            say "Installing proot-distro in Termux…"
            dpkg --configure -a >/dev/null 2>&1 || true
            apt-get update -q && apt-get install -y -q $KEEP proot-distro || die "Failed to install proot-distro"
        fi
        if ! has_container; then
            say "Installing Ubuntu container '$C'…"
            if [ "$C" = ubuntu ]; then proot-distro install "$IMAGE"; else proot-distro install -n "$C" "$IMAGE"; fi
            has_container || die "Could not install Ubuntu container"
        fi
    fi

    say "Installing ffmpeg & Python 3 in Ubuntu…"
    inside "dpkg --configure -a >/dev/null 2>&1 || true; apt-get update -q && apt-get install -y -q --no-install-recommends $KEEP ca-certificates curl tar ffmpeg python3 python3-pip python3-venv" \
        || die "Could not install ffmpeg/python3 in Ubuntu"

    say "Downloading & installing rea-video into Ubuntu Python venv…"
    mkdir -p "$ROOTFS$T"
    cat > "$ROOTFS$T/.rea-video-inner-install.sh" <<EOS
set -euo pipefail
mkdir -p '$T'
rm -rf '$T/rea-video-src.tmp' '$T/rea-video-src'
mkdir -p '$T/rea-video-src.tmp'
curl -fsSL --retry 3 '$REPO_ARCHIVE_URL' | tar --no-same-owner -xz -C '$T/rea-video-src.tmp'
SRC_DIR=\$(find '$T/rea-video-src.tmp' -maxdepth 2 -type d -name rea-video-src | head -n1 || true)
if [ -z "\$SRC_DIR" ] || [ ! -d "\$SRC_DIR" ]; then
    SRC_DIR=\$(find '$T/rea-video-src.tmp' -maxdepth 2 -type d -name rea-video | head -n1 || true)
fi
[ -d "\$SRC_DIR" ] || { echo 'rea-video source folder missing in archive' >&2; exit 1; }
mv "\$SRC_DIR" '$T/rea-video-src'
SKILL_DIR=\$(find '$T/rea-video-src.tmp' -maxdepth 4 -type d -path '*/rea-video/skills/rea-video' | head -n1 || true)
if [ -n "\$SKILL_DIR" ] && [ -d "\$SKILL_DIR" ]; then
    rm -rf '$T/rea-video-skill'
    mv "\$SKILL_DIR" '$T/rea-video-skill'
fi
rm -rf '$T/rea-video-src.tmp'
[ -x '$T/rea-video-venv/bin/pip' ] || python3 -m venv '$T/rea-video-venv'
'$T/rea-video-venv/bin/pip' install -q --upgrade pip wheel
if '$T/rea-video-venv/bin/pip' install --no-cache-dir --prefer-binary '$T/rea-video-src[ocr]'; then
    if '$T/rea-video-venv/bin/pip' show opencv-python >/dev/null 2>&1; then
        '$T/rea-video-venv/bin/pip' uninstall -y opencv-python >/dev/null 2>&1 || true
        '$T/rea-video-venv/bin/pip' install --no-cache-dir --force-reinstall --no-deps 'opencv-python-headless>=4.8,<5'
    fi
else
    echo 'Optional OCR wheel skipped on this architecture; installing core rea-video…'
    '$T/rea-video-venv/bin/pip' install --no-cache-dir --prefer-binary '$T/rea-video-src'
fi
ln -sf '$T/rea-video-venv/bin/rea-video' /usr/local/bin/rea-video
'$T/rea-video-venv/bin/python' -c "import cv2, numpy, yaml, videomd, onnxruntime"
'$T/rea-video-venv/bin/rea-video' --help >/dev/null
EOS
    inside "bash '$T/.rea-video-inner-install.sh'"
    rc=$?
    rm -f "$ROOTFS$T/.rea-video-inner-install.sh"
    [ $rc -eq 0 ] || die "rea-video Python setup failed"

    mkdir -p "$SHARE" "$BIN"
    if [ "$RUNTIME" = chroot ]; then
        [ -f "$HERE/rea-video-chroot" ] && install -m 755 "$HERE/rea-video-chroot" "$BIN/rea-video"
    else
        [ -f "$HERE/rea-video" ] && cp -f "$HERE/rea-video" "$SHARE/rea-video" && chmod 755 "$SHARE/rea-video" && ln -sf "$SHARE/rea-video" "$BIN/rea-video"
    fi

    SKILL_SRC="$ROOTFS$T/rea-video-skill"
    [ -d "$SKILL_SRC" ] || SKILL_SRC="$ROOTFS$T/rea-video-src/skills/rea-video"
    if [ -d "$SKILL_SRC" ]; then
        for home_dot in "$UH/.claude" "$UH/.codex" "$UH/.agents" "$UH/.gemini"; do
            as_user mkdir -p "$home_dot/skills"
            if [ ! -e "$home_dot/skills/rea-video" ] || [ -L "$home_dot/skills/rea-video" ]; then
                as_user ln -sfn "$SKILL_SRC" "$home_dot/skills/rea-video"
            fi
        done
    fi

    ok "rea-video installed! Run 'rea-video --help' or use /plu:rea-video in chat."
}

step_status() {
    local has_ffmpeg=no has_cli=no has_ubuntu=no
    if [ "$RUNTIME" = chroot ]; then
        has_ubuntu=yes
        [ -x /usr/bin/ffmpeg ] && has_ffmpeg=yes
        [ -x "$T/rea-video-venv/bin/rea-video" ] && has_cli=yes
    else
        has_container && has_ubuntu=yes
        [ -x "$ROOTFS/usr/bin/ffmpeg" ] && has_ffmpeg=yes
        [ -x "$ROOTFS$T/rea-video-venv/bin/rea-video" ] && [ -x "$BIN/rea-video" ] && has_cli=yes
    fi
    echo "ubuntu=$has_ubuntu"
    echo "ffmpeg=$has_ffmpeg"
    echo "cli=$has_cli"
}

step_uninstall() {
    inside "rm -rf '$T/rea-video-venv' '$T/rea-video-src' '$T/rea-video-skill' /usr/local/bin/rea-video" 2>/dev/null || true
    rm -f "$BIN/rea-video"
    ok "rea-video removed"
}

case "${1:-install}" in
    install) step_install ;;
    status) step_status ;;
    uninstall) step_uninstall ;;
    *) die "Usage: bash rea-video-setup.sh [install|status|uninstall]" ;;
esac
