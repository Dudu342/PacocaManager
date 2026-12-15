-- Paçoca Manager: histórico automático de alterações
-- Execute uma única vez no SQL Editor do projeto Supabase.
-- O histórico começa a ser registrado após a instalação desta migração.

CREATE TABLE IF NOT EXISTS public.historico_alteracoes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    usuario_id uuid,
    tabela text NOT NULL,
    operacao text NOT NULL CHECK (operacao IN ('INSERT', 'UPDATE', 'DELETE')),
    registro_id text,
    dados_anteriores jsonb,
    dados_novos jsonb,
    criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_historico_user_criado
    ON public.historico_alteracoes (user_id, criado_em DESC);

CREATE INDEX IF NOT EXISTS idx_historico_user_tabela
    ON public.historico_alteracoes (user_id, tabela);

ALTER TABLE public.historico_alteracoes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuário pode consultar o próprio histórico"
    ON public.historico_alteracoes;

CREATE POLICY "Usuário pode consultar o próprio histórico"
    ON public.historico_alteracoes
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Usuário pode restaurar o próprio histórico"
    ON public.historico_alteracoes;

CREATE POLICY "Usuário pode restaurar o próprio histórico"
    ON public.historico_alteracoes
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Usuário pode atualizar o próprio histórico"
    ON public.historico_alteracoes;

CREATE POLICY "Usuário pode atualizar o próprio histórico"
    ON public.historico_alteracoes
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE ON public.historico_alteracoes TO authenticated;

CREATE OR REPLACE FUNCTION public.registrar_historico_alteracoes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_anterior jsonb;
    v_novo jsonb;
    v_user_id uuid;
    v_usuario_id uuid;
    v_registro_id text;
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_novo := to_jsonb(NEW);
        v_anterior := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
        v_anterior := to_jsonb(OLD);
        v_novo := to_jsonb(NEW);
    ELSE
        v_anterior := to_jsonb(OLD);
        v_novo := NULL;
    END IF;

    v_user_id := COALESCE(
        NULLIF(v_novo ->> 'user_id', '')::uuid,
        NULLIF(v_anterior ->> 'user_id', '')::uuid,
        auth.uid()
    );
    v_usuario_id := auth.uid();
    v_registro_id := COALESCE(v_novo ->> 'id', v_anterior ->> 'id');

    -- Não grava eventos sem proprietário identificável.
    IF v_user_id IS NULL THEN
        IF TG_OP = 'DELETE' THEN
            RETURN OLD;
        END IF;
        RETURN NEW;
    END IF;

    INSERT INTO public.historico_alteracoes (
        user_id,
        usuario_id,
        tabela,
        operacao,
        registro_id,
        dados_anteriores,
        dados_novos
    )
    VALUES (
        v_user_id,
        v_usuario_id,
        TG_TABLE_NAME,
        TG_OP,
        v_registro_id,
        v_anterior,
        v_novo
    );

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$;

DO $$
DECLARE
    v_tabela text;
    v_tabelas text[] := ARRAY[
        'clientes',
        'vendas',
        'pagamentos',
        'pagamentos_saldos_iniciais',
        'despesas',
        'custos_producao',
        'saldos_iniciais'
    ];
BEGIN
    FOREACH v_tabela IN ARRAY v_tabelas LOOP
        IF to_regclass(format('public.%I', v_tabela)) IS NOT NULL THEN
            EXECUTE format(
                'DROP TRIGGER IF EXISTS trg_historico_alteracoes ON public.%I',
                v_tabela
            );
            EXECUTE format(
                'CREATE TRIGGER trg_historico_alteracoes
                 AFTER INSERT OR UPDATE OR DELETE ON public.%I
                 FOR EACH ROW EXECUTE FUNCTION public.registrar_historico_alteracoes()',
                v_tabela
            );
        END IF;
    END LOOP;
END;
$$;
