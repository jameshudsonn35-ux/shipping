INSERT INTO "notification_templates" ("key", "name", "subject", "body", "active")
VALUES
  ('payment_approved', 'Manual payment approved', 'Payment verified: {{payment}}', 'We verified your manual payment of {{amount}} for shipment {{tracking}}. Thank you.', true),
  ('payment_declined', 'Manual payment declined', 'Payment needs attention: {{payment}}', 'We could not verify your manual payment of {{amount}} for shipment {{tracking}}. Reason: {{reason}}. Contact support if you need help.', true)
ON CONFLICT ("key") DO NOTHING;