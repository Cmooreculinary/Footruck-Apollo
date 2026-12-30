"""
Paint Shop API Tests - Testing truck design endpoints with full state persistence
Tests: POST /api/truck-designs, GET /api/truck-designs/latest
The signed-in test account needs a paid year or its free day, because these designs use every truck upgrade.
Focus: All new fields (lettering_x, lettering_y, lettering_font, awning_color, lights_color, racing_stripe_color, etc.)
"""
import pytest
import requests
import os
import uuid

BASE_URL = os.environ.get("BACKEND_URL", "http://localhost:8000").rstrip("/")
FRONTEND_URL = os.environ.get("FRONTEND_URL", "").rstrip("/")

pytestmark = pytest.mark.skipif(
    os.environ.get("RUN_API_TESTS") != "1",
    reason="API integration tests are opt-in; set RUN_API_TESTS=1 to run them.",
)

class TestPaintShopAPI:
    """Test Paint Shop truck design API endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup test data"""
        self.test_design = {
            "primary_color": "#EC5B13",
            "accent_color": "#2C2C2C",
            "finish_type": "GLOSS",
            "business_name": f"TEST_TACO_FIESTA_{uuid.uuid4().hex[:6]}",
            "base_model": "truck_01",
            "paint_id": 2,
            "split_pattern": "horizontal",
            "wrap_id": "stripes_h",
            "wrap_opacity": 0.5,
            # Lettering fields - NEW
            "lettering_font": "GOTHIC",
            "lettering_color": "#FFFFFF",
            "lettering_size": 3,
            "lettering_x": 50.0,
            "lettering_y": 45.0,
            "lettering_outline": "none",
            "letter_spacing": "normal",
            # Accessories - NEW
            "awning": "solid",
            "awning_color": "#CC0000",
            "lights_color": "#FF6600",
            "signage_illuminated": True,
            "racing_stripe_color": "#FFFFFF",
            "racing_stripe_width": "medium",
            "accessories": ["led_underglow", "roof_signage", "racing_stripe"],
            # Logo fields - NEW
            "logo_x": 50.0,
            "logo_y": 40.0,
            "logo_scale": 1.0,
            "logo_rotation": 0.0
        }
    
    def test_api_health(self):
        """Test API root endpoint is healthy"""
        response = requests.get(f"{BASE_URL}/api/")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        print("✓ API health check passed")
    
    def test_create_truck_design_with_all_fields(self, signed_in_headers):
        """Test POST /api/truck-designs with full payload including all new fields"""
        response = requests.post(
            f"{BASE_URL}/api/truck-designs",
            json=self.test_design,
            headers=signed_in_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # Verify all fields are returned
        assert data["primary_color"] == self.test_design["primary_color"]
        assert data["accent_color"] == self.test_design["accent_color"]
        assert data["finish_type"] == self.test_design["finish_type"]
        assert data["business_name"] == self.test_design["business_name"]
        assert data["base_model"] == self.test_design["base_model"]
        assert data["paint_id"] == self.test_design["paint_id"]
        
        # Verify NEW lettering fields
        assert data["lettering_font"] == self.test_design["lettering_font"]
        assert data["lettering_color"] == self.test_design["lettering_color"]
        assert data["lettering_size"] == self.test_design["lettering_size"]
        assert data["lettering_x"] == self.test_design["lettering_x"]
        assert data["lettering_y"] == self.test_design["lettering_y"]
        assert data["lettering_outline"] == self.test_design["lettering_outline"]
        assert data["letter_spacing"] == self.test_design["letter_spacing"]
        
        # Verify NEW accessory fields
        assert data["awning"] == self.test_design["awning"]
        assert data["awning_color"] == self.test_design["awning_color"]
        assert data["lights_color"] == self.test_design["lights_color"]
        assert data["signage_illuminated"] == self.test_design["signage_illuminated"]
        assert data["racing_stripe_color"] == self.test_design["racing_stripe_color"]
        assert data["racing_stripe_width"] == self.test_design["racing_stripe_width"]
        assert data["accessories"] == self.test_design["accessories"]
        
        # Verify NEW logo fields
        assert data["logo_x"] == self.test_design["logo_x"]
        assert data["logo_y"] == self.test_design["logo_y"]
        assert data["logo_scale"] == self.test_design["logo_scale"]
        assert data["logo_rotation"] == self.test_design["logo_rotation"]
        
        # Verify wrap fields
        assert data["wrap_id"] == self.test_design["wrap_id"]
        assert data["wrap_opacity"] == self.test_design["wrap_opacity"]
        
        # Verify ID was generated
        assert "id" in data
        assert len(data["id"]) > 0
        
        print("✓ Create truck design with all fields passed")
        return data
    
    def test_get_latest_truck_design(self, signed_in_headers):
        url = f"{BASE_URL}/api/truck-designs"
        create_response = requests.post(
            url, json=self.test_design, headers=signed_in_headers, timeout=10,
        )
        assert create_response.status_code == 200

        latest_url = f"{url}/latest"
        assert requests.get(latest_url, timeout=10).status_code == 401
        response = requests.get(latest_url, headers=signed_in_headers, timeout=10)
        assert response.status_code == 200
        saved = response.json()
        assert saved["id"] == create_response.json()["id"]
        for field, value in self.test_design.items():
            assert saved[field] == value, field

    def test_get_all_truck_designs(self, signed_in_headers):
        url = f"{BASE_URL}/api/truck-designs"
        create_response = requests.post(
            url, json=self.test_design, headers=signed_in_headers, timeout=10,
        )
        assert create_response.status_code == 200
        saved_id = create_response.json()["id"]

        assert requests.get(url, timeout=10).status_code == 401
        response = requests.get(url, headers=signed_in_headers, timeout=10)
        assert response.status_code == 200
        designs = response.json()
        assert isinstance(designs, list)
        assert any(design["id"] == saved_id for design in designs)

    def test_create_design_with_minimal_fields(self, signed_in_headers):
        """Test POST /api/truck-designs with only required fields"""
        minimal_design = {
            "primary_color": "#FFFFFF",
            "accent_color": "#000000",
            "finish_type": "MATTE",
            "business_name": "TEST_MINIMAL"
        }
        
        response = requests.post(
            f"{BASE_URL}/api/truck-designs",
            json=minimal_design,
            headers=signed_in_headers
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["primary_color"] == minimal_design["primary_color"]
        assert data["business_name"] == minimal_design["business_name"]
        print("✓ Create design with minimal fields passed")
    
    def test_create_design_with_lettering_position(self, signed_in_headers):
        """Test that lettering_x and lettering_y are properly persisted"""
        design_with_position = {
            "primary_color": "#FF0000",
            "accent_color": "#0000FF",
            "finish_type": "CHROME",
            "business_name": "TEST_POSITIONED_TEXT",
            "lettering_x": 75.5,
            "lettering_y": 30.0,
            "lettering_font": "SCRIPT",
            "lettering_color": "#FFD700",
            "lettering_size": 4
        }
        
        response = requests.post(
            f"{BASE_URL}/api/truck-designs",
            json=design_with_position,
            headers=signed_in_headers
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["lettering_x"] == 75.5
        assert data["lettering_y"] == 30.0
        assert data["lettering_font"] == "SCRIPT"
        assert data["lettering_color"] == "#FFD700"
        print("✓ Create design with lettering position passed")
    
    def test_create_design_with_racing_stripe(self, signed_in_headers):
        """Test racing stripe fields are properly persisted"""
        design_with_stripe = {
            "primary_color": "#000000",
            "accent_color": "#FFFFFF",
            "finish_type": "GLOSS",
            "business_name": "TEST_RACING_STRIPE",
            "racing_stripe_color": "#FF0000",
            "racing_stripe_width": "bold",
            "accessories": ["racing_stripe"]
        }
        
        response = requests.post(
            f"{BASE_URL}/api/truck-designs",
            json=design_with_stripe,
            headers=signed_in_headers
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["racing_stripe_color"] == "#FF0000"
        assert data["racing_stripe_width"] == "bold"
        assert "racing_stripe" in data["accessories"]
        print("✓ Create design with racing stripe passed")
    
    def test_create_design_with_all_accessories(self, signed_in_headers):
        """Test all accessory fields are properly persisted"""
        design_with_accessories = {
            "primary_color": "#EC5B13",
            "accent_color": "#2C2C2C",
            "finish_type": "METALLIC",
            "business_name": "TEST_ALL_ACCESSORIES",
            "awning": "striped",
            "awning_color": "#00FF00",
            "lights_color": "#0000FF",
            "signage_illuminated": True,
            "accessories": ["led_underglow", "roof_signage", "racing_stripe"]
        }
        
        response = requests.post(
            f"{BASE_URL}/api/truck-designs",
            json=design_with_accessories,
            headers=signed_in_headers
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["awning"] == "striped"
        assert data["awning_color"] == "#00FF00"
        assert data["lights_color"] == "#0000FF"
        assert data["signage_illuminated"] == True
        assert len(data["accessories"]) == 3
        print("✓ Create design with all accessories passed")


@pytest.mark.skipif(
    not FRONTEND_URL,
    reason="Truck images are frontend static assets; set FRONTEND_URL to test them.",
)
class TestTruckImages:
    """Test truck image availability (served by the frontend deployment)"""

    @pytest.mark.parametrize("truck", [f"truck_{n:02d}" for n in range(1, 7)])
    def test_truck_image(self, truck):
        response = requests.get(f"{FRONTEND_URL}/trucks/{truck}.webp", timeout=10)
        assert response.status_code == 200
        assert response.headers.get("content-type", "").split(";", 1)[0].strip() == "image/webp"
        image = response.content
        assert len(image) >= 20
        assert image[:4] == b"RIFF"
        assert image[8:12] == b"WEBP"
        assert image[12:16] in {b"VP8 ", b"VP8L", b"VP8X"}
        assert int.from_bytes(image[4:8], "little") + 8 == len(image)


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
