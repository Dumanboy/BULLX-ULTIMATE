FROM python:3.13-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
COPY requirements.txt .
# NautilusTrader's stable Linux binary wheels are published on the vendor's
# package index; PyPI 1.231.0 itself contains only an sdist and a Windows wheel.
RUN pip install --no-cache-dir --disable-pip-version-check uv \
 && uv pip install --system --no-cache --prerelease disallow \
      --only-binary nautilus_trader \
      --extra-index-url=https://packages.nautechsystems.io/simple \
      -r requirements.txt
COPY app.py .
CMD ["python", "app.py"]
