"""Leashgate for LangChain: every tool call your agent makes is checked against your rules before it runs."""
from langchain_leashgate.middleware import LeashgateMiddleware

__all__ = ["LeashgateMiddleware"]
__version__ = "0.1.0"
