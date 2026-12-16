import apiHandler from '../../netlify/functions/api.mjs'

export async function onRequest({ request }) {
  return apiHandler(request)
}
