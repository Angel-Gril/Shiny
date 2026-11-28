import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('security_headers', Path(__file__).with_name('security-headers.py'))
headers = importlib.util.module_from_spec(spec)
spec.loader.exec_module(headers)


class SecurityHeaderTests(unittest.TestCase):
    def test_location_headers_and_proxy_overrides_retain_a_common_policy(self):
        source = '''# braces in comments { are not scopes
server {
    listen 443 ssl;
    add_header X-Robots-Tag "noindex, nofollow" always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    location = / { try_files /index.html =404; add_header Cache-Control "no-cache"; }
    location ~ "^/code/{1,2}$" {
        proxy_hide_header Set-Cookie;
        proxy_pass http://127.0.0.1:3001;
    }
    location /api/ { proxy_pass http://127.0.0.1:3001; }
}
'''
        result = headers.harden(source)
        self.assertEqual(3, result.count(headers.INCLUDE))
        self.assertIn('add_header X-Robots-Tag "noindex, nofollow" always;', result)
        self.assertIn('add_header Cache-Control "no-cache";', result)
        self.assertIn('proxy_hide_header Set-Cookie;', result)
        self.assertIn('location /api/ { proxy_pass http://127.0.0.1:3001; }', result)
        self.assertNotIn('add_header Referrer-Policy', result)
        self.assertEqual(result, headers.harden(result))

    def test_public_portal_include_keeps_content_policy_and_asset_fallbacks(self):
        source = '''location = / {
    root /releases/portal/site;
    add_header Content-Security-Policy "default-src 'self'; object-src 'none'" always;
    add_header X-Content-Type-Options nosniff always;
    add_header Cache-Control "no-cache" always;
}
location @old_assets { root /releases/old/site; try_files $uri =404; }
'''
        result = headers.harden(source)
        self.assertEqual(1, result.count(headers.INCLUDE))
        self.assertIn('add_header Content-Security-Policy "default-src', result)
        self.assertIn('location @old_assets { root /releases/old/site; try_files $uri =404; }', result)
        self.assertEqual(result, headers.harden(result))

    def test_unterminated_configuration_is_rejected(self):
        for source in ['server {', 'location / { add_header A "unterminated; }']:
            with self.assertRaises(ValueError):
                headers.harden(source)

    def test_header_bearing_if_is_rejected_for_manual_review(self):
        with self.assertRaisesRegex(ValueError, 'unsupported context: if'):
            headers.harden('server { location / { if ($request_method = OPTIONS) { add_header A B; } } }')


if __name__ == '__main__':
    unittest.main()
