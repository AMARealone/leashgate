"""A refund tool guarded by Leashgate. In the console, add a rule such as:
"Refunds above $100 need approval." Then run: python refund_agent.py"""
from leashgate import Leashgate, ActionBlocked, ApprovalRequired

lg = Leashgate(agent="refunds-bot")


@lg.guard("refund_customer")
def refund_customer(order_id: str, amount: float) -> str:
    # Your real payment code goes here.
    return f"Refunded ${amount} on {order_id}"


for amount in (25, 4800):
    try:
        print(refund_customer(order_id="A-1042", amount=amount))
    except ApprovalRequired as e:
        print(f"${amount}: waiting for a human decision ({e.approval_id})")
    except ActionBlocked as e:
        print(f"${amount}: blocked. {e}")
