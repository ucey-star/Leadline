import os
import psycopg
from contextlib import asynccontextmanager

DATABASE_URL = os.getenv("DATABASE_URL")

async def get_conn():
    return await psycopg.AsyncConnection.connect(DATABASE_URL)

async def fetchrow(query:str, *args):
    async with await get_conn() as conn:
        async with conn.cursor() as cur:
            await cur.execute(query, args)
            return await cur.fetchone()

async def fetchall(query:str, *args):
    async with await get_conn() as conn:
        async with conn.cursor() as cur:
            await cur.execute(query, args)
            return await cur.fetchall()