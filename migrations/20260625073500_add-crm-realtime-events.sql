INSERT INTO realtime.channels (pattern, description, enabled)
VALUES
  ('crm:conversations', 'Sabaiya CRM conversation list updates', true),
  ('crm:conversation:%', 'Sabaiya CRM per-conversation updates', true)
ON CONFLICT (pattern) DO UPDATE
SET description = EXCLUDED.description,
    enabled = EXCLUDED.enabled;

CREATE OR REPLACE FUNCTION public.crm_realtime_publish(
  p_channel_name text,
  p_event_name text,
  p_payload jsonb
)
RETURNS void AS $$
BEGIN
  PERFORM realtime.publish(p_channel_name, p_event_name, p_payload);
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'CRM realtime publish failed for channel %, event %: %',
    p_channel_name,
    p_event_name,
    SQLERRM;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, realtime, pg_temp;

CREATE OR REPLACE FUNCTION public.notify_crm_message_insert()
RETURNS trigger AS $$
DECLARE
  payload jsonb;
  conversation_channel text;
BEGIN
  payload := jsonb_build_object(
    'type', 'message_created',
    'conversationId', NEW.conversation_id,
    'contactId', NEW.contact_id,
    'messageId', NEW.id,
    'direction', NEW.direction,
    'senderType', NEW.sender_type,
    'createdAt', NEW.created_at
  );
  conversation_channel := 'crm:conversation:' || NEW.conversation_id::text;

  PERFORM public.crm_realtime_publish('crm:conversations', 'message_created', payload);
  PERFORM public.crm_realtime_publish(conversation_channel, 'message_created', payload);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, realtime, pg_temp;

DROP TRIGGER IF EXISTS crm_message_insert_realtime_trigger ON public.messages;
CREATE TRIGGER crm_message_insert_realtime_trigger
AFTER INSERT ON public.messages
FOR EACH ROW
EXECUTE FUNCTION public.notify_crm_message_insert();

CREATE OR REPLACE FUNCTION public.notify_crm_conversation_change()
RETURNS trigger AS $$
DECLARE
  payload jsonb;
  conversation_channel text;
BEGIN
  payload := jsonb_build_object(
    'type', 'conversation_changed',
    'conversationId', NEW.id,
    'contactId', NEW.contact_id,
    'status', NEW.status,
    'unreadCount', NEW.unread_count,
    'aiEnabled', NEW.ai_enabled,
    'aiMode', NEW.ai_mode,
    'humanTakeover', NEW.human_takeover,
    'lastMessageAt', NEW.last_message_at,
    'updatedAt', NEW.updated_at
  );
  conversation_channel := 'crm:conversation:' || NEW.id::text;

  PERFORM public.crm_realtime_publish('crm:conversations', 'conversation_changed', payload);
  PERFORM public.crm_realtime_publish(conversation_channel, 'conversation_changed', payload);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, realtime, pg_temp;

DROP TRIGGER IF EXISTS crm_conversation_insert_realtime_trigger ON public.conversations;
CREATE TRIGGER crm_conversation_insert_realtime_trigger
AFTER INSERT ON public.conversations
FOR EACH ROW
EXECUTE FUNCTION public.notify_crm_conversation_change();

DROP TRIGGER IF EXISTS crm_conversation_update_realtime_trigger ON public.conversations;
CREATE TRIGGER crm_conversation_update_realtime_trigger
AFTER UPDATE ON public.conversations
FOR EACH ROW
WHEN (
  OLD.status IS DISTINCT FROM NEW.status OR
  OLD.assigned_user_id IS DISTINCT FROM NEW.assigned_user_id OR
  OLD.ai_enabled IS DISTINCT FROM NEW.ai_enabled OR
  OLD.ai_mode IS DISTINCT FROM NEW.ai_mode OR
  OLD.human_takeover IS DISTINCT FROM NEW.human_takeover OR
  OLD.priority IS DISTINCT FROM NEW.priority OR
  OLD.last_message_at IS DISTINCT FROM NEW.last_message_at OR
  OLD.last_message_preview IS DISTINCT FROM NEW.last_message_preview OR
  OLD.unread_count IS DISTINCT FROM NEW.unread_count
)
EXECUTE FUNCTION public.notify_crm_conversation_change();

CREATE OR REPLACE FUNCTION public.notify_crm_contact_update()
RETURNS trigger AS $$
DECLARE
  conversation_row record;
  payload jsonb;
BEGIN
  payload := jsonb_build_object(
    'type', 'contact_updated',
    'contactId', NEW.id,
    'leadStage', NEW.lead_stage,
    'leadScore', NEW.lead_score,
    'optedOut', NEW.opted_out,
    'updatedAt', NEW.updated_at
  );

  PERFORM public.crm_realtime_publish('crm:conversations', 'contact_updated', payload);

  FOR conversation_row IN
    SELECT id FROM public.conversations WHERE contact_id = NEW.id
  LOOP
    PERFORM public.crm_realtime_publish(
      'crm:conversation:' || conversation_row.id::text,
      'contact_updated',
      payload || jsonb_build_object('conversationId', conversation_row.id)
    );
  END LOOP;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, realtime, pg_temp;

DROP TRIGGER IF EXISTS crm_contact_update_realtime_trigger ON public.contacts;
CREATE TRIGGER crm_contact_update_realtime_trigger
AFTER UPDATE ON public.contacts
FOR EACH ROW
WHEN (
  OLD.display_name IS DISTINCT FROM NEW.display_name OR
  OLD.email IS DISTINCT FROM NEW.email OR
  OLD.city IS DISTINCT FROM NEW.city OR
  OLD.source IS DISTINCT FROM NEW.source OR
  OLD.lead_stage IS DISTINCT FROM NEW.lead_stage OR
  OLD.lead_score IS DISTINCT FROM NEW.lead_score OR
  OLD.opted_out IS DISTINCT FROM NEW.opted_out OR
  OLD.opt_out_reason IS DISTINCT FROM NEW.opt_out_reason OR
  OLD.last_user_message_at IS DISTINCT FROM NEW.last_user_message_at OR
  OLD.last_business_message_at IS DISTINCT FROM NEW.last_business_message_at OR
  OLD.customer_service_window_expires_at IS DISTINCT FROM NEW.customer_service_window_expires_at OR
  OLD.updated_at IS DISTINCT FROM NEW.updated_at
)
EXECUTE FUNCTION public.notify_crm_contact_update();

CREATE OR REPLACE FUNCTION public.notify_crm_message_status_insert()
RETURNS trigger AS $$
DECLARE
  message_row record;
  payload jsonb;
BEGIN
  SELECT id, conversation_id, contact_id
  INTO message_row
  FROM public.messages
  WHERE id = NEW.message_id
     OR whatsapp_message_id = NEW.whatsapp_message_id
  ORDER BY created_at DESC
  LIMIT 1;

  IF message_row.conversation_id IS NULL THEN
    RETURN NEW;
  END IF;

  payload := jsonb_build_object(
    'type', 'message_status_updated',
    'conversationId', message_row.conversation_id,
    'contactId', message_row.contact_id,
    'messageId', message_row.id,
    'statusEventId', NEW.id,
    'whatsappMessageId', NEW.whatsapp_message_id,
    'status', NEW.status,
    'createdAt', NEW.created_at
  );

  PERFORM public.crm_realtime_publish('crm:conversations', 'message_status_updated', payload);
  PERFORM public.crm_realtime_publish(
    'crm:conversation:' || message_row.conversation_id::text,
    'message_status_updated',
    payload
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, realtime, pg_temp;

DROP TRIGGER IF EXISTS crm_message_status_insert_realtime_trigger ON public.message_status_events;
CREATE TRIGGER crm_message_status_insert_realtime_trigger
AFTER INSERT ON public.message_status_events
FOR EACH ROW
EXECUTE FUNCTION public.notify_crm_message_status_insert();

CREATE OR REPLACE FUNCTION public.notify_crm_ai_run_insert()
RETURNS trigger AS $$
DECLARE
  contact_id uuid;
  payload jsonb;
BEGIN
  SELECT conversations.contact_id
  INTO contact_id
  FROM public.conversations
  WHERE conversations.id = NEW.conversation_id
  LIMIT 1;

  payload := jsonb_build_object(
    'type', 'ai_run_recorded',
    'conversationId', NEW.conversation_id,
    'contactId', contact_id,
    'aiRunId', NEW.id,
    'decision', NEW.decision,
    'createdAt', NEW.created_at
  );

  PERFORM public.crm_realtime_publish('crm:conversations', 'ai_run_recorded', payload);
  PERFORM public.crm_realtime_publish(
    'crm:conversation:' || NEW.conversation_id::text,
    'ai_run_recorded',
    payload
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, realtime, pg_temp;

DROP TRIGGER IF EXISTS crm_ai_run_insert_realtime_trigger ON public.ai_runs;
CREATE TRIGGER crm_ai_run_insert_realtime_trigger
AFTER INSERT ON public.ai_runs
FOR EACH ROW
EXECUTE FUNCTION public.notify_crm_ai_run_insert();
