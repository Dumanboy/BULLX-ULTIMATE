FROM python:3.13-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# Keep the two runtimes isolated: their current dependency graphs pin
# incompatible uvloop versions (NautilusTrader 0.22.1, CCXT 0.23.0).
RUN python -m venv /opt/nautilus-venv \
 && /opt/nautilus-venv/bin/pip install --no-cache-dir --disable-pip-version-check \
      --only-binary=nautilus_trader \
      --extra-index-url=https://packages.nautechsystems.io/simple \
      nautilus-trader==1.231.0 \
 && python -m venv /opt/ccxt-venv \
 && /opt/ccxt-venv/bin/pip install --no-cache-dir --disable-pip-version-check \
      ccxt==4.5.99

COPY app.py .
CMD ["python", "app.py"]
