FROM python:3.13-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
COPY requirements.txt .
# NautilusTrader stable Linux wheels are hosted on the vendor package index.
# Restrict binary selection for NautilusTrader so pip never attempts a Rust source build.
RUN python -m pip install --no-cache-dir --disable-pip-version-check \
      --verbose --only-binary=nautilus_trader \
      --extra-index-url=https://packages.nautechsystems.io/simple \
      -r requirements.txt
COPY app.py .
CMD ["python", "app.py"]
