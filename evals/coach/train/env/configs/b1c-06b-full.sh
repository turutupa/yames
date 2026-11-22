# B1 again on leg c3d2bd's data (c3da section 5, item 10): Qwen3-0.6B, every weight trained
# (fp32 master weights, bf16 autocast), lr 1e-5, THREE epochs with epoch snapshots (epoch-1,
# epoch-2, final), the snapshot chosen on validation. Rows ~1,450-1,650 tokens: --max-len 2048.
V="$HOME/scratch/yames-c3d"
KIND=full
BASE="$V/weights/Qwen3-0.6B"
TRAIN_ARGS="--full-finetune --epochs 3 --batch-size 8 --max-len 2048 --lr 1e-5 --grad-checkpointing --save-every 100 --log-every 10"
QUANTS="Q8_0 Q4_K_M"
HELDOUT=yes
