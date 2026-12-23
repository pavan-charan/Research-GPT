import logging
from functools import lru_cache

from app.core.config import settings

logger = logging.getLogger(__name__)


class GenerationUnavailable(Exception):
    """The caller should provide a source-based alternative or report a failure."""


class LLMService:
    @staticmethod
    def enabled():
        return any(
            (
                settings.GEMINI_API_KEY,
                settings.OPENAI_API_KEY,
                settings.ANTHROPIC_API_KEY,
                settings.ZAI_API_KEY,
                settings.ZHIPU_API_KEY,
                settings.GLM_API_KEY,
            )
        )

    @staticmethod
    def generate_text(
        prompt: str,
        system_instruction: str | None = None,
        response_format: str = "text",
    ) -> str:
        as_json = response_format == "json"
        if settings.GEMINI_API_KEY:
            try:
                from google import genai

                with genai.Client(
                    api_key=settings.GEMINI_API_KEY, http_options={"timeout": 60000}
                ) as client:
                    text = client.models.generate_content(
                        model=settings.GEMINI_MODEL,
                        contents=prompt,
                        config={
                            "system_instruction": system_instruction,
                            "response_mime_type": "application/json"
                            if as_json
                            else "text/plain",
                        },
                    ).text
                    if text:
                        return text
            except Exception:
                logger.warning("Gemini unavailable.")
        zai_key = settings.ZAI_API_KEY or settings.ZHIPU_API_KEY or settings.GLM_API_KEY
        for key, model, base in [
            (settings.OPENAI_API_KEY, settings.OPENAI_MODEL, None),
            (zai_key, settings.ZAI_MODEL, "https://open.bigmodel.cn/api/paas/v4/"),
        ]:
            if not key:
                continue
            try:
                from openai import OpenAI

                messages = []
                if system_instruction:
                    messages.append({"role": "system", "content": system_instruction})
                messages.append({"role": "user", "content": prompt})
                with OpenAI(
                    api_key=key, base_url=base, timeout=60, max_retries=1
                ) as client:
                    text = (
                        client.chat.completions.create(
                            model=model,
                            messages=messages,
                            response_format={
                                "type": "json_object" if as_json else "text"
                            },
                        )
                        .choices[0]
                        .message.content
                    )
                    if text:
                        return text
            except Exception:
                logger.warning("Chat completion unavailable for %s.", model)
        if settings.ANTHROPIC_API_KEY:
            try:
                from anthropic import Anthropic

                with Anthropic(
                    api_key=settings.ANTHROPIC_API_KEY, timeout=60, max_retries=1
                ) as client:
                    response = client.messages.create(
                        model=settings.ANTHROPIC_MODEL,
                        max_tokens=4096,
                        system=system_instruction or "Answer accurately.",
                        messages=[{"role": "user", "content": prompt}],
                    )
                    return (
                        response.content[0]
                        .text.strip()
                        .removeprefix("```json")
                        .removesuffix("```")
                        .strip()
                    )
            except Exception:
                logger.warning("Anthropic unavailable.")
        raise GenerationUnavailable("No model available.")

    @staticmethod
    @lru_cache
    def _local_model(name):
        from sentence_transformers import SentenceTransformer

        return SentenceTransformer(name)

    @staticmethod
    def generate_embedding(text: str, *, query=False):
        if settings.EMBEDDING_PROVIDER == "gemini" and settings.GEMINI_API_KEY:
            from google import genai

            with genai.Client(api_key=settings.GEMINI_API_KEY) as client:
                return (
                    client.models.embed_content(
                        model=settings.GEMINI_EMBEDDING_MODEL,
                        contents=text,
                        config={
                            "task_type": "RETRIEVAL_QUERY"
                            if query
                            else "RETRIEVAL_DOCUMENT"
                        },
                    )
                    .embeddings[0]
                    .values
                )
        if settings.EMBEDDING_PROVIDER == "openai" and settings.OPENAI_API_KEY:
            from openai import OpenAI

            with OpenAI(api_key=settings.OPENAI_API_KEY, timeout=30) as client:
                return (
                    client.embeddings.create(
                        input=[text], model="text-embedding-3-small"
                    )
                    .data[0]
                    .embedding
                )
        if settings.EMBEDDING_PROVIDER == "local":
            return (
                LLMService._local_model(settings.EMBEDDING_MODEL_NAME)
                .encode(text)
                .tolist()
            )
        raise GenerationUnavailable(
            "Configure an embedding provider and its dependencies."
        )
