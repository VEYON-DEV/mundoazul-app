#!/bin/sh
set -eu
# Certbot ejecuta este hook solo después de una renovación exitosa.
case " ${RENEWED_DOMAINS:-} " in
    *" apimundoazul.veyon.dev "*)
        nginx -t
        systemctl reload nginx
        ;;
esac
