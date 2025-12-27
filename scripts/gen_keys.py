import secrets
print("Generating secure random keys...")
print("Secret Key:")
print(secrets.token_hex(32))
print(' "="*64 ')
print("Key generation complete. Please copy the generated keys for your use.")