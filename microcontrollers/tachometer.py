# tachometer.py
# Run this file on the raspberry pi with a connected IR sensor
# Insert the windtunnel motor RPM into PostgreSQL database
# Use IR Sensor to measure RPM


import psycopg2                 # PostgreSQL
from psycopg2 import sql        # PostgreSQL
import queue                    # hands sensor edges to the main loop
import time                     # sleep
import sys                      # exit early
import os                       # .env
from dotenv import load_dotenv  # .env
from gpiozero import DigitalInputDevice # IR sensor

# ==============================================================================
# Helper Functions

# Called by gpiozero each time the IR sensor sees the reflective mark (rising edge)
# Edges closer together than the RPM limit allows are the IR reading bouncing, so skip them
def record_edge():
    global last_edge_ts
    ts = time.monotonic_ns()
    if ts - last_edge_ts >= MIN_ROTATION_NS:
        last_edge_ts = ts
        edges.put(ts)

# Wait for the next rising edge without using the CPU
# Returns its timestamp, or None if the deadline passes first
def wait_for_edge(deadline_ns):
    remaining_s = (deadline_ns - time.monotonic_ns()) / NANO_TO_SECONDS
    if remaining_s <= 0:
        return None
    try:
        return edges.get(timeout=remaining_s)
    except queue.Empty:
        return None

# Calculate rpm by timing one full rotation
def get_rpm() -> int:
    deadline_ns = time.monotonic_ns() + TIMEOUT * NANO_TO_SECONDS

    # Throw away edges that arrived while we were busy (e.g. inserting to the database)
    while not edges.empty():
        edges.get_nowait()

    start_ts = wait_for_edge(deadline_ns)
    if start_ts is None:
        return 0 # Timeout

    end_ts = wait_for_edge(deadline_ns)
    if end_ts is None:
        return 0 # Timeout

    return int(60 * NANO_TO_SECONDS / (end_ts - start_ts))

# Decide whether to trust a reading
# A sudden jump (above 500 from a stop, or more than 3x the last reading) could be
# noise, so only believe it once several readings in a row agree. This lets the
# script start up while the motor is already spinning fast.
def is_believable(rpm) -> bool:
    global jump_rpm, jump_count

    jump_limit = 3 * last_rpm if last_rpm > 0 else 500
    if rpm <= jump_limit:
        jump_count = 0
        return True

    if jump_count > 0 and abs(rpm - jump_rpm) <= 0.2 * jump_rpm:
        jump_count += 1
    else:
        jump_count = 1
    jump_rpm = rpm

    if jump_count >= JUMP_CONFIRMATIONS:
        jump_count = 0
        return True
    return False

def insert_db(rpm):
    # Declare which wind tunnel table to insert into (depends on .env file)
    is_closed = os.getenv("DB_TABLE") == "closed"
    if is_closed:
        TABLE_NAME = "closed_tachometer"
    else:
        TABLE_NAME = "open_tachometer"

    # Insert reading into SQL Database
    sql_insert = psycopg2.sql.SQL("INSERT INTO {table} (rpm, status) VALUES (%s, %s)").format(
        table=psycopg2.sql.Identifier(TABLE_NAME)
    )

    if rpm > 0:
        status = 'Running'
    else:
        status = 'Off'

    print(f"Inserting rpm: {rpm} into table: {TABLE_NAME}...")
    cursor.execute(sql_insert, (rpm, status)) # execute insert command
    connection.commit() # save changes to database

# ==============================================================================
# Setup SQL connection
try:
    # Load .env file as os.getenv
    if (load_dotenv() == False):
        raise Exception("Failed to load .env file")

    # Connect to existing database
    print("Connecting to PostgreSQL database...")
    connection = psycopg2.connect(
        host=os.getenv("DB_HOST"),
        dbname=os.getenv("DB_NAME"),
        user=os.getenv("DB_USER"),
        password=os.getenv("DB_PASSWORD"),
        port=os.getenv("DB_PORT")
    )

    # Create a cursor to perform database operations
    cursor = connection.cursor()

except Exception as error:
    print("Error while connecting to PostgreSQL", error)
    sys.exit(1)  # stop the program, error code 1

# ==============================================================================
# Setup IR Sensor
IR_PIN = 17
NANO_TO_SECONDS = 1000000000
RPM_LIMIT = 2500
MIN_ROTATION_NS = 60 * NANO_TO_SECONDS // RPM_LIMIT # shortest possible rotation
TIMEOUT = 5
JUMP_CONFIRMATIONS = 3  # matching readings needed before a sudden jump is believed

edges = queue.SimpleQueue() # timestamps of rising edges, filled by record_edge
last_edge_ts = 0            # most recent edge that was kept

# TODO: Send error when this pin is not receiving anything
# No bounce_time: it would drop marks that pass the sensor in under 5 ms.
# record_edge skips bounces instead.
ir_sensor = DigitalInputDevice(IR_PIN, pull_up=True)
ir_sensor.when_activated = record_edge

# ==============================================================================
# Main Loop 

INSERT_DELAY = 1      # seconds to delay inserts
last_insert_ts = 0      # last insert timestamp
last_rpm = 0
jump_rpm = 0            # most recent reading that looked like a sudden jump
jump_count = 0          # how many of those in a row have agreed

try:
    while True:
        try: 
            rpm = get_rpm() # Receive RPM from Raspberry Pi

            # accept rpm only if its not bogus
            if not is_believable(rpm):
                print(f"Ignoring sudden jump from {last_rpm} to {rpm} rpm until it repeats")
                continue

            last_rpm = rpm

            # Insert RPM value to database, only if enough time has passed
            if (time.time() - last_insert_ts) >= INSERT_DELAY:
                last_insert_ts = time.time()
                insert_db(rpm) 
                
            
        except Exception as error:
            print("Error while reading from sensor or inserting to database: ", error)
            connection.rollback()

except KeyboardInterrupt:
    print("Stopped by user")

# Close out all connections
finally:
    if cursor:
        cursor.close()
    if connection:
        connection.close()
        print("PostgreSQL connection closed")