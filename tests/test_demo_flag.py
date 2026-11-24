"""The session payload tells the frontend whether this is the demo account."""
from app.seeds import seed_demo_data


def test_demo_user_is_flagged(client, app):
    seed_demo_data()
    body = client.post('/api/auth/login', json={'email': 'demo@aa.io', 'password': 'password'}).get_json()
    assert body['isDemo'] is True
    assert client.get('/api/auth/').get_json()['isDemo'] is True


def test_other_users_are_not(client, app):
    seed_demo_data()
    body = client.post('/api/auth/login', json={'email': 'marnie@aa.io', 'password': 'password'}).get_json()
    assert body['isDemo'] is False
