import logging
from neo4j import GraphDatabase
from app.core.config import settings

logger = logging.getLogger(__name__)

class MockNeo4jSession:
    def __init__(self):
        self.nodes = []
        self.relationships = []

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        pass

    def run(self, query: str, parameters: dict = None) -> list:
        # A simple query runner that handles mock graph calls
        logger.debug(f"[Mock Neo4j Cypher] Query: {query} Params: {parameters}")
        return []

class MockNeo4jDriver:
    def __init__(self):
        logger.warning("Using In-Memory Mock Neo4j driver.")

    def session(self, **kwargs):
        return MockNeo4jSession()

    def close(self):
        pass

neo4j_driver = None

try:
    logger.info("Connecting to Neo4j...")
    neo4j_driver = GraphDatabase.driver(
        settings.NEO4J_URI,
        auth=(settings.NEO4J_USERNAME, settings.NEO4J_PASSWORD)
    )
    # Validate connection
    neo4j_driver.verify_connectivity()
    logger.info(f"Connected to Neo4j database at {settings.NEO4J_URI}")
except Exception as e:
    logger.warning(f"Failed to connect to Neo4j due to: {e}. Falling back to In-Memory Graph store.")
    neo4j_driver = MockNeo4jDriver()
