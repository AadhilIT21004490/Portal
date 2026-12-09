-- AlterTable
ALTER TABLE "students" ADD COLUMN     "erased_at" TIMESTAMPTZ(3);


-- NFR-1.7 erasure: the audit log stays append-only (NFR-7.1) except for one
-- path. Inside a transaction that sets acl.pdpa_erasure = 'on', an UPDATE may
-- replace the before/after snapshots and clear the IP; every other column must
-- stay the same, and rows can never be deleted.
CREATE OR REPLACE FUNCTION audit_log_block_change() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND current_setting('acl.pdpa_erasure', true) = 'on'
     AND NEW.id = OLD.id
     AND NEW.actor_id IS NOT DISTINCT FROM OLD.actor_id
     AND NEW.action = OLD.action
     AND NEW.entity = OLD.entity
     AND NEW.entity_id IS NOT DISTINCT FROM OLD.entity_id
     AND NEW.created_at = OLD.created_at
     AND (NEW.ip IS NULL OR NEW.ip IS NOT DISTINCT FROM OLD.ip)
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$ LANGUAGE plpgsql;
