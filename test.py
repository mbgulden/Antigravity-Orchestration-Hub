import sqlite3, requests
import json

import os
DB_PATH = os.path.join(os.path.dirname(__file__), '.agents', 'state.db')
c=sqlite3.connect(DB_PATH).cursor()
c.execute("SELECT value FROM cached_config WHERE key='autoContinue.geminiApiKey'")
row=c.fetchone()
api_key=row[0] if row else ''

url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key='+api_key
payload = {'contents': [{'role':'user','parts':[{'text':'test'}]}]}
try:
    r=requests.post(url, json=payload, timeout=20)
    print(r.status_code)
    print(r.text)
except Exception as e:
    print(e)
