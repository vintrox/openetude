# OpenEtude Classroom in a container, for a school server. See README.md, "On a school server".
#   docker build -t openetude-classroom .
#   docker run -d --name openetude -p 8790:8790 -p 127.0.0.1:8799:8799 -v openetude-data:/app/data \
#              -e MUSIC_TUTOR_HOSTS=music.your-school.org openetude-classroom
# Put it behind the school's HTTPS reverse proxy: browsers allow the microphone only on https pages.
# The server control panel is on port 8799, published to the host's own 127.0.0.1 only (open http://localhost:8799).
FROM python:3.14-slim
WORKDIR /app
COPY . .
ENV MUSIC_TUTOR_LISTEN=0.0.0.0 MUSIC_TUTOR_PANEL_LISTEN=0.0.0.0 PYTHONUNBUFFERED=1
VOLUME ["/app/data"]
EXPOSE 8790 8799
CMD ["python", "manager.py"]
