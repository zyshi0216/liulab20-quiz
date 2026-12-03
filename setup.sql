create extension if not exists pgcrypto with schema extensions;
create table public.quiz_room (
  id integer primary key check (id=1), question integer not null default 1,
  round integer not null default 1, opened boolean not null default false,
  password_hash text not null, admin_token uuid not null default gen_random_uuid()
);
-- Set your chosen admin password in the next statement after installation.
insert into public.quiz_room(id,password_hash)
values (1,extensions.crypt(gen_random_uuid()::text,extensions.gen_salt('bf')));
create table public.quiz_answers (
  seq bigint generated always as identity primary key,
  round integer not null, player uuid not null, name text not null,
  choice text not null, answer text not null, unique(round,player)
);
alter table public.quiz_room enable row level security;
alter table public.quiz_answers enable row level security;
revoke all on public.quiz_room,public.quiz_answers from anon,authenticated;

create function public.quiz_action(op text, data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  room public.quiz_room%rowtype;
  result jsonb;
begin
  if op in ('submit','open','close','next','reset') then
    select * into room from public.quiz_room where id=1 for update;
  else
    select * into room from public.quiz_room where id=1;
  end if;
  if op = 'login' then
    if coalesce(length(data->>'password'),0) not between 1 and 72
       or extensions.crypt(data->>'password',room.password_hash) is distinct from room.password_hash then
      return jsonb_build_object('error','管理员密码错误');
    end if;
    return jsonb_build_object('token',room.admin_token);
  end if;
  if op in ('admin','open','close','next','reset') and
     (data->>'token') is distinct from room.admin_token::text then
    return jsonb_build_object('error','管理员登录已失效，请刷新后重新登录');
  end if;
  case op
    when 'open' then room.opened := true;
    when 'close' then room.opened := false;
    when 'next' then
      room.question := room.question + 1;
      room.round := room.round + 1;
      room.opened := false;
    when 'reset' then
      delete from public.quiz_answers;
      room.round := room.round + 1;
      room.opened := false;
    when 'submit' then
      if not room.opened or (data->>'round')::integer is distinct from room.round then
        return jsonb_build_object('error','本轮已收题或已重置');
      end if;
      if coalesce(data->>'choice','') not in ('A','B','C','D','文字')
        or coalesce(length(btrim(data->>'name')),0) not between 1 and 30
        or (data->>'choice'='文字' and coalesce(length(btrim(data->>'answer')),0) not between 1 and 300) then
        return jsonb_build_object('error','请检查姓名和答案');
      end if;
      insert into public.quiz_answers(round,player,name,choice,answer)
      values(room.round,(data->>'player')::uuid,btrim(data->>'name'),data->>'choice',
        case when data->>'choice'='文字' then btrim(data->>'answer') else '' end)
      on conflict(round,player) do nothing;
    when 'state' then null;
    when 'admin' then null;
    else return jsonb_build_object('error','未知操作');
  end case;
  if op in ('open','close','next','reset') then
    update public.quiz_room set question=room.question,round=room.round,opened=room.opened where id=1;
  end if;
  result := jsonb_build_object('question',room.question,'round',room.round,'opened',room.opened);
  if op in ('admin','open','close','next','reset') then
    result := result || jsonb_build_object(
      'count',(select count(*) from public.quiz_answers where round=room.round),
      'first',coalesce((select jsonb_object_agg(choice,name) from (
        select distinct on (choice) choice,name from public.quiz_answers
        where round=room.round order by choice,seq
      ) winners),'{}'::jsonb),
      'texts',coalesce((select jsonb_agg(jsonb_build_object('name',name,'answer',answer) order by seq)
        from public.quiz_answers where round=room.round and choice='文字'),'[]'::jsonb));
  elsif op in ('state','submit') then
    result := result || jsonb_build_object('submitted',exists(
      select 1 from public.quiz_answers where round=room.round and player=(data->>'player')::uuid
    ));
  end if;
  return result;
end $$;
revoke all on function public.quiz_action(text,jsonb) from public;
grant execute on function public.quiz_action(text,jsonb) to anon;
