#!/bin/sh
# Copia el robot al servidor y lo reinicia.   sh robot/instalar.sh usuario@servidor llave [archivo_con_el_secreto]
# El secreto sólo hace falta la primera vez; viaja por ssh y queda legible sólo para el sistema.
set -eu
H=$1; K=$2; cd "$(dirname "$0")"
URL="https://$(tr -d '\r\n ' < ../SUPABASE_REF.txt).supabase.co/functions/v1/robot"
ssh -i "$K" "$H" 'mkdir -p /tmp/mfr'
scp -q -i "$K" robot.py llenador.js tiendas.json simular.py portales.txt misfinanzas-robot.service misfinanzas-entrena.service misfinanzas-entrena.timer "$H:/tmp/mfr/"
if [ $# -gt 2 ]; then { printf 'ROBOT_URL=%s\nROBOT_SECRETO=' "$URL"; cat "$3"; echo; } | ssh -i "$K" "$H" 'sudo sh -c "umask 077; cat > /etc/misfinanzas-robot.env"'; fi
ssh -i "$K" "$H" 'set -e
id misfinanzas >/dev/null 2>&1 || sudo useradd --system --shell /usr/sbin/nologin misfinanzas
sudo mkdir -p /opt/misfinanzas-robot
[ -x /opt/misfinanzas-robot/venv/bin/python ] || { sudo python3 -m venv /opt/misfinanzas-robot/venv; sudo /opt/misfinanzas-robot/venv/bin/pip -q install playwright; }
sudo install -m 644 /tmp/mfr/robot.py /tmp/mfr/llenador.js /tmp/mfr/tiendas.json /tmp/mfr/simular.py /tmp/mfr/portales.txt /opt/misfinanzas-robot/
sudo install -m 644 /tmp/mfr/misfinanzas-robot.service /tmp/mfr/misfinanzas-entrena.service /tmp/mfr/misfinanzas-entrena.timer /etc/systemd/system/
rm -r /tmp/mfr; sudo systemctl daemon-reload; sudo systemctl enable -q misfinanzas-robot; sudo systemctl enable -q --now misfinanzas-entrena.timer; sudo systemctl restart misfinanzas-robot; sleep 8
systemctl is-active misfinanzas-robot; sudo journalctl -u misfinanzas-robot -n 8 --no-pager -o cat'
