import {handle} from './handler.mjs';
Deno.serve(request=>handle(request,{
 account:Deno.env.get('SINDIKASHA_CF_ACCOUNT_ID'),
 token:Deno.env.get('SINDIKASHA_CF_TOKEN'),
 url:Deno.env.get('SUPABASE_URL'),
 key:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
}));
