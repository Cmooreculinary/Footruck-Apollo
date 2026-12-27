import os

import pytest

# Tests sign their own session tokens; give them an explicit test-only key
# instead of relying on a production fallback.
os.environ.setdefault("JWT_SECRET", "test-only-jwt-secret-that-is-long-enough")


@pytest.fixture
def signed_in_headers():
    token = os.environ.get("TEST_SESSION_TOKEN")
    if not token:
        pytest.skip("Set TEST_SESSION_TOKEN to run signed-in API integration tests.")
    return {"Authorization": f"Bearer {token}"}
