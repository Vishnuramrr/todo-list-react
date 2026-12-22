
import { createClient } from '@supabase/supabase-js'
import { initializeConnection } from './connectionSetup'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

const connection = initializeConnection(createClient,
  supabaseUrl,
  supabasePublishableKey
)
export const supabase = connection.client
export const connectionUnavailable = connection.unavailable
