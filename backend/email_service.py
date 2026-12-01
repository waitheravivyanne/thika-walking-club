
import json
import os
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError


def send_email(recipient, subject, html_content, attachments=None):
    api_key = os.getenv("RESEND_API_KEY")
    sender_email = os.getenv("MAIL_FROM")

    if not api_key or not sender_email:
        print("Resend email configuration is missing.")
        return False

    payload = {
        "from": sender_email,
        "to": [recipient],
        "subject": subject,
        "html": html_content
    }

    if attachments:
        payload["attachments"] = [
            {
                "filename": attachment["name"],
                "content": attachment["content"]
            }
            for attachment in attachments
        ]

    request_data = json.dumps(payload).encode("utf-8")

    request = Request(
        "https://api.resend.com/emails",
        data=request_data,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": (
                "Mozilla/5.0 (X11; Linux x86_64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/146.0.0.0 Safari/537.36"
            )
        },
        method="POST"
    )

    try:
        with urlopen(request, timeout=30) as response:
            result = json.loads(response.read().decode("utf-8"))
            print(f"Resend accepted email. ID: {result.get('id')}")
            return True

    except HTTPError as error:
        error_details = error.read().decode("utf-8", errors="replace")
        print(
            f"Resend email request failed. "
            f"HTTP {error.code}: {error_details}"
        )
        return False

    except (URLError, TimeoutError, OSError) as error:
        print(f"Resend connection failed: {error}")
        return False

    except (ValueError, KeyError) as error:
        print(f"Unexpected Resend response: {error}")
        return False
