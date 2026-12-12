import unittest

from build_manifest import validate_bio, validate_news


class ValidateBioTests(unittest.TestCase):
    def test_paragraphs_support_links_and_strong_text(self):
        bio = [[
            {"text": "Advised by "},
            {"text": "Advisor", "url": "https://example.com/"},
            {"text": " and "},
            {"text": "proactive", "strong": True},
        ], [{"text": "Another paragraph."}]]
        self.assertEqual(validate_bio(bio), [])

    def test_invalid_bio_content_is_reported(self):
        self.assertTrue(validate_bio([]))
        errors = validate_bio([[], [
            {"text": " "},
            {"text": "Unsafe link", "url": "javascript:alert(1)"},
            {"text": "Bad formatting", "strong": "yes"},
        ]])
        self.assertEqual(len(errors), 4)


class ValidateNewsTests(unittest.TestCase):
    def test_valid_entries_allow_same_month_and_inline_links(self):
        news = [
            {"date": "2026-11", "content": [{"text": "Read "}, {"text": "more", "url": "https://example.com/news", "emphasis": True}]},
            {"date": "2026-11", "content": [{"text": "Another update."}]},
            {"date": "2026-01", "content": [{"text": "Older update."}]},
        ]
        self.assertEqual(validate_news(news), [])

    def test_invalid_dates_and_order_are_reported(self):
        news = [
            {"date": "2026-01", "content": [{"text": "First."}]},
            {"date": "2026-02", "content": [{"text": "Out of order."}]},
            {"date": "2026-13", "content": [{"text": "Invalid month."}]},
            {"date": "0000-01", "content": [{"text": "Invalid year."}]},
        ]
        errors = validate_news(news)
        self.assertTrue(any("ordered newest first" in error for error in errors))
        self.assertEqual(sum("valid YYYY-MM" in error for error in errors), 2)

    def test_malformed_content_and_urls_are_reported(self):
        news = [
            {"date": "2026-01", "content": [
                {"text": " "},
                {"text": "Bad scheme", "url": "javascript:alert(1)"},
                {"text": "Bad port", "url": "https://example.com:invalid"},
                {"text": "Whitespace", "url": "https://example.com/a b"},
                {"text": "Bad emphasis", "emphasis": "yes"},
                "not a fragment",
            ]},
            {"date": "2025-01", "content": []},
        ]
        errors = validate_news(news)
        self.assertEqual(len(errors), 7)
        self.assertTrue(validate_news(None))


if __name__ == "__main__":
    unittest.main()
