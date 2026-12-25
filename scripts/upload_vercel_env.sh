#!/bin/bash
set -e

ENV_FILE=".env"

if [ ! -f "$ENV_FILE" ]; then
  echo "Error: $ENV_FILE not found!"
  exit 1
fi

echo "Uploading environment variables from $ENV_FILE to Vercel..."

while IFS='=' read -r key val || [ -n "$key" ]; do
  # Trim whitespace
  key=$(echo "$key" | xargs)
  val=$(echo "$val" | xargs)

  # Skip empty lines or comments
  if [[ -z "$key" || "$key" =~ ^# ]]; then
    continue
  fi

  for env_target in production preview development; do
    echo "Adding $key to $env_target..."
    printf "%s" "$val" | vercel env add "$key" "$env_target" --type config --force || true
  done
done < "$ENV_FILE"

echo "Done uploading environment variables!"
