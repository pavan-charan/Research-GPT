FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 HOST=0.0.0.0
COPY requirements*.txt ./
ARG EMBEDDING_PROVIDER=keyword
RUN case "$EMBEDDING_PROVIDER" in \
    local) pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu && pip install --no-cache-dir -r requirements-vectors.txt ;; \
    gemini|openai) pip install --no-cache-dir -r requirements.txt "chromadb>=1,<2" ;; \
    keyword) pip install --no-cache-dir -r requirements.txt ;; \
    *) exit 1 ;; esac
COPY app ./app
COPY run.py .
EXPOSE 8000
CMD ["python","run.py"]
