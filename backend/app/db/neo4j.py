from app.core.config import settings

neo4j_driver = None
if settings.NEO4J_URI:
    from neo4j import GraphDatabase

    neo4j_driver = GraphDatabase.driver(
        settings.NEO4J_URI, auth=(settings.NEO4J_USERNAME, settings.NEO4J_PASSWORD)
    )
