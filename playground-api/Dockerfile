# Stage 1: build the cantera-mc wheel (not on PyPI yet)
FROM rust:1-slim AS wheel
ARG CANTERA_REPO=https://github.com/ianflcc/cantera
ARG CANTERA_REF=main
RUN apt-get update && apt-get install -y --no-install-recommends git python3-pip python3-venv build-essential \
    && rm -rf /var/lib/apt/lists/*
RUN python3 -m venv /opt/m && /opt/m/bin/pip install maturin
RUN git clone --depth 1 --branch "$CANTERA_REF" "$CANTERA_REPO" /src
WORKDIR /src/crates/cantera-py
RUN /opt/m/bin/maturin build --release -o /wheels

# Stage 2: the API
FROM python:3.11-slim
RUN useradd -m -u 1000 app
WORKDIR /home/app
COPY --from=wheel /wheels/*.whl /tmp/wheels/
COPY requirements.txt .
RUN pip install --no-cache-dir /tmp/wheels/*.whl -r requirements.txt && rm -rf /tmp/wheels
COPY --chown=app:app app ./app
COPY --chown=app:app tests ./tests
COPY --chown=app:app pytest.ini .
USER app
EXPOSE 7860
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
