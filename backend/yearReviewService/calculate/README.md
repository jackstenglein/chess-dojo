Run the calculation script with:

```
AWS_SDK_LOAD_CONFIG=true stage=dev go run . -period 2025 -env dev -workers 8 2>&1 | tee
```

`stage` selects the DynamoDB tables. `-period` is the year to calculate. `-env` labels the local `reviews-<env>.json` dump. `-workers` is how many users to process at once.
